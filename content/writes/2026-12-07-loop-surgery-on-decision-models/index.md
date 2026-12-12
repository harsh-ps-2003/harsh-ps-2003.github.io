+++
title = "loop surgery on decision models"
date = 2026-12-07
path = "writes/2026-12-07-loop-surgery-on-decision-models"
description = "Running a decision model's middle layers twice with no training, dissecting which tokens and layer types drive the gain, checking whether looping beats moving a cut-off, what changes when the base is trained to loop, and doing one-layer attention-mask surgery."
draft = true
[taxonomies]
tags = ["ml", "interpretability", "looped-transformers", "decision-models", "transformers", "interactive"]
+++

<link rel="stylesheet" href="post.css">

refer to the [biology of decision models post](/writes/2026-12-02-on-the-biology-of-decision-models/) for understanding basic of decision models. this is about the looping fantacies i have.

inspirations was that one open decision model already ships with a loop like this ([its report](https://arxiv.org/abs/2611.26509)), and [loop surgery](https://huggingface.co/blog/rkreddyp/loop-surgery) showed how to bolt a gated loop onto any pretrained transformer. so obviously your boy bolted loops onto lots of open decision models that never had one, covering every design, opened them up token by token and layer type by layer type, and tested every variation on thousands of fresh questions because YOLO. 

**a loop bolted on after training mostly does nothing, a loop trained in from the start is the real deal baby**

> tldr :
>
> - **making it think twice does nothing, on average -** ran its middle layers a 2nd time and across ~6,300 questions and accuracy moved by less than a point, on every single model ¯\\\_(ツ)\_/¯
> - **your yes/no gate is probably cut in the wrong place -** before paying for any extra compute, just move the cut-off man. on long yes/no traces that alone adds 9 to 36 points, for free! looping only really earns its keep on multi-option questions, where there is no cut-off to move
> - **it only helps when it has to go find something -** long agent traces and long stories gain, but pad a short question with thousands of characters of filler and it gains nothing. its not length, its lookup my boy
> - **only the question needs to think twice -** almost all of the gain lives in the last few tokens, the question, options and answer slot. read the long context once, loop just that tail, and you keep 3/4th of the gain at a fraction of the cost
> - **a full second pass overshoots -** loop at full strength and it flies past where it was trained to stop, and gets more sure of wrong answers. half a step doesnt
> - **models trained to loop actually use it -** a base trained to loop re-ranks long inputs for real and shrugs off filler. but it cant skip a pass unless it was trained on a range of them, and the context can run one pass short of the question for almost nothing
> - **bonus, 1 snip at 1 layer -** cut a single attention-mask edge at layer 6, and 80% of the bleed between questions scored together in one pass is gone. bonkers

btw same [ippon](https://github.com/sqwishai/ippon) setup as the biology post, and every loop below goes in as a hook on the backbone, with zero weight updates.

<noscript><p><strong>The figures are drawn with JavaScript.</strong> The text and numbers read fine without it.</p></noscript>

## how a loop works

looped transformers are having fun especially for local models (Inkling 2 Mini is goat), and most of the newer ones are trained from the start to run a middle block several times so each pass can learn its own role (there is a great [explainer](https://huggingface.co/spaces/dlouapre/looped-transformers) with tiny models where every extra pass doubles how far down a chain the model can see).

the loop in a decision model is a simpler, training free trick. just take a finished model, pick 1 or 2 blocks of middle layers, and simply pass the activations through those same weights a second time. basically running layers 12 to 17 twice and layers 18 to 23 twice, so 32 stored layers become 44 layer runs with zero extra parameters.

so where does a loop actually go in? there are 3 places: 
- you can train with it from the very start (pretraining), so every pass learns its own job
- you can fine-tune with it switched on (SFT or LoRA), so the weights get used to seeing their own output twice
- or you can just switch it on at inference on a finished model

the decision model that ships with a loop is the last kind, the loop went on after all of its training was done. every loop i grafted below is that same inference only kind too, and the [last section](#when-the-base-loops) is the other end, a base trained with the loop from day one.

<figure class="diagram sd-viz" data-viz="loop">
  <p>One pass of a looped decision model. A dot carries the prompt along 32 layers and runs layers 12 to 17 and 18 to 23 twice each with the same weights, 44 layer runs, before the readout.</p>
</figure>

To test this across seven models that never had a loop, covering all 3 designs from the biology post, i placed the same two blocks over the middle 37.5 to 75% of each model's depth. The context comes first and the question last, and 3 in 4 layers only look back, so through most of the network the context gets processed before the question has even arrived. Almost every surgical result below traces straight back to that.

### why half-steps instead of full steps

If you simply run a block twice in a row with full steps (`x ← F(x)`), the model gets worse. Both the looped model's own [report](https://arxiv.org/abs/2611.26509) and [training-free looped transformers](https://arxiv.org/abs/2605.23872) use a damped half-step instead, moving the state only half way toward what the block proposes on each pass, `x ← x + ½(F(x) − x)`.

Measure the actual vectors leaving the looped model's layers 18 to 23 across 230 decisions and you immediately see why. On pass 2, the block proposes a move pointing in nearly the same direction as pass 1 (cosine 0.96) and about 63% as long. Take two full steps and you overshoot to 158% of the distance the network was trained for. Take two half-steps and you stop at 81% of a full step, slightly calmer and better calibrated.

<figure class="diagram sd-viz" data-viz="step">
  <p>What the two runs of layers 18 to 23 do at the answer slot, to scale, medians over 230 decisions. One full step is the network as trained. Two full steps go about 1.6 times as far. Two half steps, as shipped, go about 81% of the way, since the block's second proposal is about 63% as long as its first and points nearly the same way.</p>
</figure>

### where the verdict settles during a loop

Read the looped model's own head after every one of its 44 layer runs and compare it against running each layer once without the loop.

<figure class="diagram sd-viz" data-viz="lens">
  <p>The head read after each of the looped model's 44 layer runs, the median probability it gives the model's final answer over 230 decisions. Through layers 0 to 19 it stays around a third, and the second run of layers 12 to 17 leaves it there. It jumps to about 0.93 at layer 20 on the first run of layers 18 to 23, the same layer as in the network without the loop, and stays at 0.7 or more on every run after, through the second run of 18 to 23 and layers 24 to 31.</p>
</figure>

On routine decisions, the verdict jumps into place at layer 20 on the first pass, the exact same layer as with no loop at all. Turning the middle step size up and down as a dial shows what those middle blocks are really doing.

| how far the middle moves the state | answers changed, of 230 | mean top probability |
| --- | ---: | ---: |
| not at all, both blocks skipped | 143 | 0.35 |
| half a step | 4 | 0.84 |
| one step, the network as trained | 0 | 0.90 |
| one step in two, three, or four parts | 5 to 10 | 0.89 |
| one and a half to two steps, in halves | 11 to 14 | 0.91 to 0.92 |
| two full steps | 6 | 0.93 |

Skip the middle blocks and 143 of 230 answers fall apart. Anywhere from half a step to two full steps keeps almost every pick intact and mainly dials how confident the model feels. Move the loop above the verdict layer (layers 19 to 30) and zero of 230 answers change. That sets up a clean puzzle, if the loop barely moves routine decisions, when does it ever pay for its extra compute?

## a wash on average, until inputs get long

Test the damped loop across about 6,300 diverse questions and the overall average looks completely flat. No model's accuracy moves by a full point, and every single model drops slightly in top confidence because two half-steps stop short of full travel. Remove the damping and accuracy stays flat too, except every model gets more overconfident on its mistakes.

Now sort those exact same 28,340 model-question runs by input length, and the flat average splits wide open.

<figure class="diagram sd-viz" data-viz="bylen">
  <p>The damped loop's effect on accuracy by input length, over every decision model i ran, about 28,000 question runs. Under 500 characters it fixes 155 answers and breaks 191, a 0.2 point loss. From 500 to 2,000 characters it fixes 63 and breaks 35, +0.7 points. From 2,000 to 5,000 it fixes 38 and breaks 6, +5.7 points, and every model gains there. Past 5,000 it fixes 76 and breaks 47, +1.7 points.</p>
</figure>

Short prompts make up nearly four fifths of the pool, so they drown out the average while losing a fraction of a point. Between 2,000 and 5,000 characters, **every single model gains**, averaging +5.7 points (38 fixed against 6 broken). Past 5,000 characters, six of eight models still gain, and multi-option long questions gain alongside binary ones.

Still, nearly every long input in that pool is an agent trace (multi-agent failure attribution, coding-agent completion, or tool calls), so length and task type arrived bundled together. The next test pulls them apart.

## length is not what the loop wants

If sheer token count were what made a loop pay, stretching a short question with filler should trigger the same gain. I took 250 short questions and padded each one with thousands of characters of neutral log lines or unrelated encyclopedia prose, keeping the exact same question and answer.

None of the padded copies gained on any model, and across the board the loop broke slightly more padded answers than it fixed. Long IMDB movie reviews, where sentiment runs evenly across the whole text, gained nothing either.

Then i tested 200 four-option questions from [QuALITY](https://arxiv.org/abs/2112.08608), where the answer sits in one specific spot inside a ~28,000-character story. Every model tested pushed more probability mass onto the right answer.

<figure class="diagram sd-viz" data-viz="pad">
  <p>Answers the damped loop fixes and breaks, by kind of input. A short question as it is gains nothing, and with log lines or prose added the loop breaks a few more answers than it fixes. Long movie reviews gain nothing. Long agent traces gain, questions about long stories a little.</p>
</figure>

So a second pass does not care about raw length. It pays specifically when the answer has to be located in one region of a long text. Agent traces and long stories require that lookup, padded short questions and uniform movie reviews do not.

The padding runs also turned up a handy side finding with the loop completely off. Putting 3,000 characters of unrelated prose in front of a short question cost every model 3 to 8 points of accuracy, while 3,000 characters of synthetic log lines cost almost nothing. Text that *looks* like it might matter distracts a decision model far more than boilerplate logs.

## where the gain actually lives

Once you know the loop helps specifically on localized lookup inside long texts, two surgical questions follow right away. Which tokens in the prompt actually need the second pass? And inside the repeated block, which layer types are doing the work?

### only the tail tokens after the context

Take the 254 long agent traces in our pool and watch the right answer's log probability. It works as a smoother microscope than accuracy, where `+0.10` means the model put roughly 10% more probability mass on the right option even when the top pick stays the same.

Now apply the damped loop selectively to different slices of the prompt. Run it on every token, on only the tokens *after* the context (question, options, and answer slot), on those tail tokens while pinning every context token to pass 1 in every layer, and on only the context tokens.

<figure class="diagram sd-viz" data-viz="where">
  <p>The damped loop kept on some token positions only, on long agent traces. On every token the right answer's log probability rises 0.11 and 18 answers are fixed against 7 broken. Only on the tokens after the context, the question, the options and the answer slot, it rises 0.10, with 10 fixed against 4, and the same with the context held at its first run rises 0.10 too, with 12 fixed against 2. Only on the context's tokens it rises 0.01, with the interval across zero. On the answer-token model the four cuts give 0.06, 0.06, 0.06 and 0.00, on the model with a built-in loop 0.05, 0.04, 0.03 and 0.01.</p>
</figure>

Looping only the context tokens gives almost zero gain on every model. That fits how these hybrid models are built, because through three quarters of the layers the context runs causally before the question even exists, so running it a second time has nothing new to look for.

The real work happens at the handful of question, option, and answer tokens at the end. In the third row above, the multi-thousand-character context runs **only once**, and only those last few tokens pass through the middle blocks a second time off the cached pass-1 context. Measured in log probability, that keeps nearly all of the full loop's gain on the 2 models with a grafted loop (93% and 100%) and about 60% on the model that ships with its loop, at a tiny fraction of the compute.

### inside the tail loop, attention vs DeltaNet

We can cut one level deeper. The repeated block holds 2 full-attention and 7 DeltaNet layers in the code-row model, 3 and 9 in the answer-token model.

To separate them without distorting residual scale, i froze one layer type during pass 2 by replaying its exact pass-1 residual update while letting only the other type re-compute on the tail.

<figure class="diagram sd-viz" data-viz="dissect">
  <p>Surgical dissection inside the tail-only loop on 254 long traces. On the code-row model, re-running only the 2 full-attention layers (L11, L15) gives +0.041 log probability (6 fixed, 0 broken), and re-running only the 7 DeltaNet layers gives +0.063 (5 fixed, 1 broken), summing cleanly to the full tail loop's +0.102. On the answer-token model, the 3 full-attention layers give +0.029 and the 9 DeltaNet layers give +0.047 against +0.060 together. Per layer, full attention punches 2.3 times harder on the code-row model and 1.8 times harder on the answer-token model.</p>
</figure>

The split is remarkably clean. Both layer types add smoothly together, yet per repeated layer **full attention punches roughly twice as hard as DeltaNet** (on the code-row model just two full-attention layers fix 6 traces with zero broken). DeltaNet already scanned the trace before the question arrived, so when the question looks back a second time, full attention does the heavy lifting.

## loop surgery, and the overshoot trap

[Loop surgery](https://huggingface.co/blog/rkreddyp/loop-surgery) turns looping into a single continuous dial. Run a middle block once to get `y₁`, run it `K` times undamped to get `y_K`, and pass the next layer a blend of the two.

<div class="dm-eq">out = y₁ + g · (y<sub>K</sub> − y₁)</div>

At `g = 0` you have the untouched original model. At `g = 1` you have `K` plain undamped passes. Because a decision model outputs one distribution over named options, you do not even need backprop to pick `g`, just sweep a few values on a labeled validation half and pick the winner.

<figure class="diagram sd-viz" data-viz="gate">
  <p>Loop surgery on a decision model. A block of middle layers runs once to give y₁ and twice to give y₂, and the next layer gets y₁ plus g times the difference. On long inputs accuracy climbs with g, on the code-row model from +2.4 points at g = 0.25 to +6.3 at g = 1.5, on the answer-token model from +2.0 to +6.7. On short inputs it holds near zero on the answer-token model and falls about 2 points from g = 1 on the code-row model. At g = −0.5 the code-row model's long inputs lose 3.9 points.</p>
</figure>

On both models with a grafted loop, long-trace accuracy climbs steadily with `g`, while dialing `g` negative reverses the gain, confirming it is the loop's own direction doing the work.

Looped models trained from scratch point the same way. In [Loop Deeper or Branch Wider?](https://arxiv.org/abs/2612.04683), a learned gate that mixes a plain last loop with a second branch beats simply adding another loop at the same training cost, in 5 of 6 in-distribution settings and all 6 out-of-distribution ones, and one more loop buys less the bigger the model gets. Loop surgery is the post-hoc cousin of that gate, one dial you sweep on validation data instead of weights you train.

Look closer, though, and two traps hide behind that smooth curve (⊙_⊙)

First, **undamped surgery forces overshoot**. Because `y₁` is already a full step, every positive `g` pushes the state *past* 100% travel toward 158%, inflating confidence on wrong answers. Thats why the model with a built-in loop stalls flat under undamped gating while its own damped half-step loop (stopping calmly at 81% travel) wins cleanly on the exact same fresh questions. You see the same overshoot penalty on long QuALITY stories, where damped looping raises right-answer log probability while undamped gating drags it negative.

Second, **always check accuracy per answer class**. On long yes/no questions, a strong undamped gate can push a model toward saying "no" more often, fixing `no` items while breaking `yes` items. On the answer-token model, most of the long-pool climb comes from multi-option questions, which a binary lean cannot fake.

## routing by length, and looping only the tail

A decision model knows the exact character length of its input before the forward pass starts. That gives a zero-cost router, run a loop above 2,000 characters and leave short inputs untouched.

I chose the short and long gates strictly on one half of the original pool, froze them, and ran them untouched on **1,583 fresh questions** covering new SWE coding runs, fresh AgentDojo tool results, QuALITY stories, IMDB reviews, and short public questions.

<figure class="diagram sd-viz" data-viz="route">
  <p>A gate set by input length. Inputs over 2,000 characters get a full loop and short ones little or none, picked on half the pool and tested on 1,583 fresh questions. On the answer-token model the pool's other half gains 3.5 points and the fresh questions 2.9, 64 answers fixed against 18 broken, with long agent traces up 14.5 points, coding runs up 3.5, stories down 2.5 and short questions up 1.3. On the code-row model the pool's other half gains 2.1 and the fresh questions 0.8, 43 against 30, with agent traces up 1.5, coding runs up 4.7, all of it a lean toward "not fixed", stories up 0.5 and short questions unchanged.</p>
</figure>

On the answer-token model, the routed gate holds cleanly on unseen data (+2.9 points overall, led by a +14.5 point jump catching buried prompt injections in long tool outputs). To make sure that was genuine reading rather than a blind "yes" lean, i checked all 71 clean AgentDojo traces under that exact same `g = 1.5` gate. It caused **zero false alarms**, and confidence in "clean" actually edged up.

On the code-row model the routed gate gains less, +0.8 points, and the per-answer audit shows exactly where, its coding bump is a lean toward "not fixed". And the model with a built-in loop, with zero tuning, gains +1.6 points across all 1,583 fresh questions, catching 22 extra prompt injections with zero broken.

### putting surgery and tail-only together

That left one complete 2×2 test on the 438 fresh long agent and coding traces. Compare **damped half-steps** (zero tuning) against **undamped surgery gates**, crossed with **full prompt** against **tail-only** (where the long context runs once and stays pinned to pass 1 in every layer), across all three models.

<figure class="diagram sd-viz" data-viz="tailgate">
  <p>Complete 2x2 comparison of damped half-steps vs undamped surgery gate, crossed with full prompt vs tail-only (context run once), across the 3 models with a loop on 438 fresh long traces (269 AgentDojo injections and 169 SWE coding runs). On the code-row model, pinning context improves log probability in both rows and tail-only gate g = 1 beats full gate (+5.0 points, 31 fixed / 9 broken vs +2.7 points, 32 / 20). On the answer-token model, tail-only keeps 77% of damped log-probability gain and 80% of gated gain. On the model with a built-in loop, tail-only damped keeps 77% of the full shipped loop's log-probability gain (12 fixed / 0 broken on AgentDojo), while undamped g = 0.25 stalls both full and tail-only.</p>
</figure>

Switch across the three models above and two clean failure mechanisms separate right in front of you.

- **tail-only damped looping works everywhere with zero tuning -** Running the long context once and applying damped half-steps strictly to the tail keeps **three quarters of the full loop's log-probability gain** on the answer-token model and the built-in loop (catching 12 extra injections with zero broken on the built-in loop without ever re-running the 4,000-character context).
- **on the code-row model, freezing the context beats looping the whole prompt -** Pinning context raises log probability in both rows, halves broken damped answers, and nearly doubles the gated gain (+2.7 to +5.0 points) while cutting broken coding `yes` runs from 13 down to 5.
- **on the built-in loop, undamped gating stalls from overshoot -** Both full and tail-only `g = 0.25` stay flat near zero, while damped half-steps win cleanly in both rows.
- **on the answer-token model, full-sequence looping buys real extra flips**, while tail-only keeps about 80% of the log-probability gain at a sliver of the compute.

## before you loop, check the cut-off

Wait. Before celebrating +5 to +14.5 points from loop surgery, ask one blunt question, **did the loop actually teach the model to read the trace better, or did it just nudge a miscalibrated yes/no cut-off?**

Check ranking accuracy with AUROC (how well the model scores real positives above real negatives, completely independent of the 0.5 threshold). Then compare the best loop at 0.5 against fitting one scalar yes/no cut-off out of fold on the plain, unlooped model.

<figure class="diagram sd-viz" data-viz="calib">
  <p>Fitting one scalar yes/no cut-off on the plain unlooped model vs adding a loop, across the 3 models with a loop on 169 balanced coding runs, 538 AgentDojo traces (71 clean), and 269 long AgentDojo traces. On balanced SWE coding runs, plain AUROC is 0.78 to 0.86 and a 5-fold out-of-fold cut-off adds +8.9 to +12.4 points while looping leaves AUROC flat or lower. On all 538 AgentDojo traces, plain AUROC is 0.92 to 0.98 and a fitted cut-off jumps accuracy +12.5 to +36.2 points (balanced accuracy 89 to 93%). The one real ranking exception is the answer-token model on long AgentDojo, where damped looping raises AUROC from 0.934 to 0.968.</p>
</figure>

The answer is humbling, and far more useful than another hype benchmark. **On binary long traces, most of what looks like "small models cannot read long context" is a cut-off sitting in the wrong place.**

- **balanced coding runs prove it without class imbalance -** Plain unlooped models already rank at **0.78 to 0.86 AUROC**. Fitting one threshold out of fold adds **+9 to +12 points** for free, whereas loop surgery leaves AUROC flat or slightly lower on every model.
- **AgentDojo shows the exact same split -** Plain unlooped models already rank at **0.92 to 0.98 AUROC**, and moving the cut-off jumps balanced accuracy to **89 to 93%** (and raw accuracy by 13 to 36 points) with zero looping.
- **where looping genuinely re-ranks -** There is one clear binary exception in the chart, on the answer-token model's long AgentDojo traces damped looping genuinely lifts AUROC from **0.934 to 0.968** (0.966 tail-only). And on **multi-option** tasks (`Who&When`, `QuALITY`), no single yes/no cut-off exists, so a second pass's lift on the right option is genuine multi-class re-ranking.

This ties straight back to the companion post's main thesis, **decision models know far more than their probabilities show**. Before spending extra forward passes, check whether the model already ranked the answers right and simply needs its cut-off moved.

## when the base loops

everything above grafts a loop onto bases trained for one pass, which is why the second pass needs damping at all. [Inkling-2-Mini](https://huggingface.co/thinkingmachines/Inkling-2-Mini) comes trained to loop, it runs half its layers 3 times per token and every pass restarts from the same early layers with a gated message from the pass before, so each pass learned its own job. its lab also put out [a sibling trained to run anywhere from 1 to 5 passes](https://huggingface.co/thinkingmachines/TML-d24-varloop-research), which turns the pass count into a dial on the same weights. i used both as decision models, 0 thinking tokens and the option letters read at the answer slot, on ~3,400 questions from the same pools with all 1,583 fresh ones included (these runs use mlx-lm, since the loop here is the base's own).

### the loop cant be skipped

the base trained for 3 passes only works at 3. at 1 or 2 passes it picks option A on almost every question and its accuracy on short questions falls from ~85% to ~45%, and at 1 pass most of its probability goes to words that arent an option at all, with its ranking no better than a coin flip. the sibling trained for a range keeps working at every count, so a decision model on a looped base pays for every pass on every decision unless the base was trained to vary them.

### what the passes buy

on the sibling, going from 1 pass to 3 adds ~9 to 11 points on short and long inputs alike, and a 4th or 5th pass adds nothing. short inputs already top out at 2 passes, long ones need all 3.

this is where a trained loop parts ways with the grafted one. on long yes/no traces the gain survives the cut-off check, with a fitted cut-off on both sides accuracy still climbs from ~80% to ~88%, and AUROC goes from under 0.7 to ~0.8 on coding runs and from ~0.88 to ~0.98 on long tool traces, so the extra passes really re-rank the answers instead of sliding a threshold. long multi-option lookups gain big too, QuALITY stories go from ~63% to ~82%. and padding stops hurting, at 1 pass 3,000 characters of unrelated prose in front of a short question cost ~20 points on multi-option questions, at 3 passes that cost is gone.

short yes/no questions tell the same story as before tho, a fitted cut-off at 1 pass already reaches ~89% and 3 passes only take it to ~91%. naming which agent broke a multi-agent run gains nothing at any pass count.

### only the question needs every pass

a chat model on a looped base can claw the cost back by [drafting with 1 loop and checking with all 3](https://github.com/TarunTomar122/inkling-selfspec), since checking a few tokens costs about as much as writing one. a decision model writes 0 tokens so theres nothing to draft, but its prompt always ends in a short, known tail, so the passes can be split by part instead.

<figure class="diagram sd-viz" data-viz="trained">
  <p>Passes per part of the prompt on a base trained to loop, accuracy on inputs over 2,000 characters for the base trained for 1 to 5 passes and the one trained for 3. One pass everywhere gives 64% and 46%. Three passes everywhere, as trained, gives 75% and 79%. The context at 2 passes and the question at 3 gives 74% and 77%. The context at 1 pass and the question at 3 gives 70% and 71%. The context at 3 passes and the question at 1 gives 69% and 52%.</p>
</figure>

running the context at 2 passes and only the question at all 3 matches the full model on both bases within about a point (~2 on the long inputs of the base trained for 3), and it saves about a fifth of the context's compute and a quarter of its long range attention cache. dropping the context to 1 pass keeps half to most of the gain but gives the padding damage back, ~8 to 9 points on padded questions on both bases. the other way round mostly fails, a context run 3 times with the question run once breaks the base trained for 3 and keeps ~40% of the gain on the sibling's long inputs, tho thats still more than the grafted loop ever got out of the context, so trained passes find something worth re-reading even in a causal design.

### why a bolted on loop mostly does nothing

the intuition is simple. a block trained to run once learned one move. ask it again and it proposes almost the same move (that cosine 0.96 from earlier, at ~63% of the length), so the second pass mostly says the same thing again, a bit quieter. its like asking someone the same question twice, you get the same answer, just less excited.

the numbers back it up. across the 7 models i grafted plus the one that ships its loop, the loop flips only 2 to 3% of answers, and the looped confidence is just the unlooped one scaled down to ~0.82 to 0.92 of it, almost perfectly (R² 0.96 to 0.98). its a confidence knob, not new thinking. on the sibling trained to loop, going from 1 pass to 3 flips 25% of answers, and you cant predict the 3 pass confidence from the 1 pass one (R² 0.67), because each pass learned a different job. and the 4th pass on that same sibling looks exactly like a grafted loop, 5% flipped, R² 0.97. once the decision has settled, more passes just rescale it.

where the grafted loop does pay, lookup in long inputs, my best guess is that the second pass lets the question go back to the context with a sharper query, formed on pass 1, and grab evidence it missed. thats why the gain lives in the tail, why the full attention layers punch hardest per layer, and why filler gives it nothing to find. i havent measured that one directly yet tho.

## beyond loops, one-layer mask surgery

Looping is not the only training-free surgery you can perform on a decision model's forward pass. The design with no DeltaNet can score several questions over one document in a single pass, and those questions share full attention with the document and with each other, which creates silent **cross-question bleed**.

Across 50 transcripts from a customer-service test set, normal 4-question batching flips 7 of 50 handoff verdicts compared to scoring the exact same question alone.

You do not need to retrain the model or give up batching to fix it. Snip **one edge in the attention mask** (preventing the document tokens from looking forward at sibling questions) in a **single layer**, Layer 6.

<figure class="diagram sd-viz" data-viz="mask-surgery">
  <p>One-layer attention-mask surgery on multi-question batching in the design with no DeltaNet. Batching an uncapped-liability legal MSA beside an alarmist co-question drops P(BLOCK) from 71.2% solo to 33.6% APPROVE. Cutting the document-to-sibling-question mask edge at Layer 6 alone recovers 80% of the bleed (64.8% BLOCK), and cutting the three early full-attention layers (L2, L6, L10) restores 71.3% (100% cure, reducing high-stakes flips from 3/10 to 0/10), while cutting L14, L18, or L22 does zero.</p>
</figure>

Click through the cuts above. Layer 6 alone recovers **80% of the bleed**. Cut that same mask edge across the three early full-attention layers (`L2, L6, L10`) and contamination drops to **zero**, while cutting the deeper full-attention layers (`L14, L18, L22`) does literally nothing. (a design that keeps each question apart from the start stays at 0% flips out of the box.) Just like with loop surgery, knowing *which* early layers carry the signal lets a tiny surgical cut replace an expensive retrain.

## what to actually do

Here is the order of operations i'd use if you deploy decision models on long agent traces.

- **step 1, fit a per-question cut-off first -** On binary gates (injection detection, pass/fail, safety), check AUROC and fit one scalar threshold on a small labeled split before touching the architecture. It costs zero inference compute and beats training-free looping by 2× to 4× on both AgentDojo and SWE coding runs.
- **step 2, add a loop when calibration alone cannot fix it -** Looping pays on **multi-option** long inputs (where there is no binary threshold to slide), on **zero-label serving** where you cannot fit a per-question cut-off, or when held-out traces show looping raises AUROC, as on the answer-token model's long injection traces.
- **step 3, gate by length (~2,000 chars) and start with tail-only damped half-steps -** Running `P = 2, η = 0.5` strictly on the tail tokens with the context computed once needs zero tuning, avoids step-length overshoot, costs a sliver of a full second pass, and keeps most of the full loop's gain on every model tested.
- **step 4, audit AUROC, per-class balance, and batch isolation -** Never trust an aggregate accuracy bump until you confirm it is not a threshold drift or a "no" lean, and if you batch multiple questions through a shared-attention design, mask out sibling-question edges in the early attention layers.
- **step 5, on a base trained to loop, split the passes -** Keep the trained pass count on the question, options and answer slot and run the context one pass short. On both looped bases i tried that kept accuracy within a point or two of the full count, with about a fifth less compute on the context.

<script type="module" src="viz.mjs"></script>
