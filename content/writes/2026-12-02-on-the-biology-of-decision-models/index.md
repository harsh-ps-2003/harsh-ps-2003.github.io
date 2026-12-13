+++
title = "on the biology of decision models"
date = 2026-12-02
path = "writes/2026-12-02-on-the-biology-of-decision-models"
description = "Mechanistic interpretability and explainability of decision models, from single neurons and circuits to single-pass explanations. Underneath the biology runs one quiet theme, decision models know far more than their probabilities show."
draft = false
[taxonomies]
tags = ["ml", "interpretability", "explainability", "decision-models", "transformers", "interactive"]
+++

<link rel="stylesheet" href="post.css">

i see a lot of hype on decision models (i peronally dislike the name, i think code in some way should always take decisions, i would prefer judgement models or something, not the best naming guy clearly). i mean its quite simple tbh, i think its interesting as it shakes people to think about the modularity of LLM design, cuz not everything needs generation.

basically they are kinda everywhere now (bloody 20ish percent of openrouter is now them!). they run one forward pass, generate 0 tokens, and give back a probability for each option, and people wire them straight into real gates, routing support tickets, blocking unsafe shell commands, and screening tool outputs for prompt injections, bla ba blaa. so i opened them up, all the way down to single fucking neuron, and some of whats in there is honestly insane. **decision models know farrrr more than their probabilities show.**

> tldr :
>
> - **it never compares your options -** sorry to break your heart, but there is no judge weighing the options in there (｡•́︿•̀｡). each option just gets asked "yes?" on its own, and the softmax rescales those separate answers to add up to 100%. in a pointer head the whole decision head is basically 1 fixed vector, and read through the base model it literally means "yes", in 5 languages. give every option its own prompt, where they never even see each other, and the models still make 85 to 99% of the same picks.
> - **it believes whatever it read last -** if you give it 2 lines that say opposite things, it will still pick a side anyway, 77 to 95% sure, often just whichever line came last. swap the 2 lines and the answer flips with them! yet inside, the middle layers catch 99 to 100% of these clashes.
> - **1 nudge and a safety gate lets everything through -** with access to its activations, just push a vector inside a pointer-head model, learned with 0 safety examples, and it approves every shell command it had blocked and waves through every prompt injection it had caught. bonkers 
> - **1 sentence blinds the guards -** echo the guard's own question back at it, negated, and the small 2B guards miss 9 in 10 prompt injections. inside the same pass, a simple probe still catches more than half of them.
> - **its always sure, even when it shouldnt be -** take the right answer off the list and it still picks something, and on more than 1 in 4 decisions it gets more sure of itself (just softmax math, but its the number your gate reads). and the usual common sense fix, a "none of these" option, doesnt save you! it still misses 16 to 61% of real gaps, and on a pointer head it costs up to 14 points of accuracy on normal inputs.
> - **the attention everyone reads looks at the wrong sentence -** the last layer finds the sentence that decided only 46% of the time. read the middle layers of the same pass and its 77%, for free.
> - **the neurons that decide were already there -** the final score is written by plain pretrained neurons, like one that normally fires right before a `true` in JSON. fine-tuning mostly just teaches the first half of the model where to send the evidence.

<figure class="diagram sd-viz" data-viz="hero">
  <p>One review, "Fits perfectly, fabric is soft, the colour is exactly like the photos. Will buy again.", asked for its sentiment. Each option gets its own "yes?". Positive's raw score is +1.1, negative's −4.8 and mixed's −2.8, which the softmax shows as 98%, under 1% and 2%. Over 162 decisions the top raw score is around +0.7 with every option there and −1.0 with the right answer deleted. Delete positive and mixed stays far below that, at −2.7, but the softmax now shows it as 93%.</p>
</figure>

## the basics

so what do people actually hand a decision model?

* **the context -** the thing being judged, a support chat with its state, a shell command, a tool result, a review. this is the only evidence it ever gets
* **the question -** what to decide about it
* **the options -** the allowed answers, short labels mostly, sometimes with a line of description each

and what comes back is one probability per option

<figure class="diagram sd-viz" data-viz="inputs">
  <p>What goes into a decision model and what comes out, for 3 real decisions of a causal pointer-head model. A review, a support ticket and an email as the context, a question about each, and the allowed options. The review comes back 98% positive, the ticket 99% technical, the email 93% job, after 1 forward pass with 0 tokens generated.</p>
</figure>

so on what basis does it decide? only the context, read through whatever the base model picked up in pretraining. it doesnt look anything up obvuously, it doesnt remember your last call (no context length headache), and it has no way to tell you the answer just isnt in there. so obviously, if the deciding fact is missing it still picks something, and if 2 lines clashes it still picks a side. a thing to ponder about maybe

most decision models share one simple blueprint - jumble those 3 into a prompt, run a pretrained base model once, and get one score per option. most of them even share the exact same base architecture, Qwen3.5 the GOAT obviously, which stacks 3 causal Gated DeltaNet layers for every 1 full-attention layer.

### how decision models differ

what changes between them comes down to 3 fundamental designs mostly :

* **causal Qwen3.5 with a pointer head -** keep the base model's left-to-right attention and score each option right at its own closing token. its the cheapest build, the one i took apart is just a small adapter and a tiny head, and the text before the options can be cached and reused btw. the catch is that an option only ever sees the options before it.
* **bidirectional Qwen3.5 with an answer slot -** open the full-attention layers up both ways, so every token sees every option, and read the verdict at one slot after all of them, off code rows or answer tokens. most of the open ones do this. some only open it inside blocks, so each block reads itself both ways, the question reads the text, but the text never sees the question ([like here](https://github.com/vllm-project/vllm/pull/63114)). the DeltaNet layers still read left to right tho, theres no opening those up.
* **no DeltaNet at all -** a different hybrid base, short convolutions and local attention instead of DeltaNet, also bidirectional with an answer slot. nothing in it carries a running memory across the whole input.

<figure class="diagram sd-viz" data-viz="arch">
  <p>A decision model. A prompt with the state, the question, the options and an answer slot goes once through a pretrained base model, mostly the Qwen3.5 hybrid of 1 gated attention layer to 3 Gated DeltaNet layers, its attention left causal or opened up both ways, sometimes with 2 middle blocks run twice. A readout turns the last layer at the answer slot, or at each option's end for a pointer head, into one logit per option, code rows, the LM head's answer-token logits, a pointer head or a decision head, then a softmax at a temperature.</p>
</figure>

and past those 3, people got pretty creative. the readout is tiny and the post-training is cheap next to pretraining, so almost every piece of the blueprint has been swapped by someone :

* **a head where options finally meet -** instead of one dot product per option, put a small cross-attention head on top. each option first pulls the evidence it needs out of the text, then the questions attend to each other and back to the text, and only then does anything get scored ([like this one](https://blog.cloudflare.com/clef-decision-models/), [walked through in full here](https://amaarora.github.io/posts/2026-25-11-deepdive-into-clef.html)).
* **an encoder instead of a decoder -** skip the chat model base and start from a small bidirectional encoder, with a decision head on top and separate image and audio encoders feeding the same trunk. the whole thing is under 600M, small enough for the edge ([like this one](https://huggingface.co/LiquidAI/d1-omni-600M)).
* **many questions, one pass -** read the text once as a shared trunk, attention and convolution work included, and hang each question off it as its own branch. a branch sees the trunk and itself, never another question, so 3 questions cost about 1.3x one ([like this one](https://www.liquid.ai/blog/d1-open)).
* **questions first -** normal prefix caching puts the text first and reuses it across questions. flip it, put the questions and options first, and they become the shared prefix, worked out once and reused for every new input. perfect when the same checks run on a stream of inputs, but it costs some accuracy, so its opt-in ([like this one](https://github.com/Mapika/decider)).
* **a different base -** swap in a [diffusion LM or a mixture of experts](https://arxiv.org/abs/2611.07854), or run [middle layers twice](https://arxiv.org/abs/2611.26509) with no extra weights.

<figure class="diagram sd-viz" data-viz="tweaks">
  <p>How decision models differ, each drawn from the prompt at the bottom up to one probability per option. The 3 common builds first. A pointer head on a model that reads left to right: the last token of each option becomes a key, the final token the query, and each option is scored by how well its key matches the query. Bidirectional with an answer slot: 1 layer in 4 opened up both ways, the verdict read at one slot through the scores of the option letters. No DeltaNet: short convolutions and local attention, many questions in one prompt, each seeing the state but never another question, each read at its own slot. Then the rarer ones. A frozen backbone with a small head where each option pulls evidence out of the text and the questions compare notes. A small encoder that reads both ways, with its own image and audio encoders and a 2-layer head reading a marker per option. The state read once as a shared trunk with each question on its own branch, 3 questions in about 1.3 times the time of 1. The questions and options put first, so they are worked out once, saved, and every new input runs only its own part. And a different backbone, a diffusion model, a mixture of experts or middle layers run twice.</p>
</figure>

and how does a base model turn into one of these? you bolt a readout on top and post-train it on labelled examples, each one a context, a question, the options and the right answer, nudging the right option's score up and the others down. thats basically it. and its tiny next to pretraining, the pointer-head model i took apart only trains under 1% of the weights.

so what does all that training actually teach it? way less than you'd think (¬‿¬) the knowledge, and even the neurons that write the final score, were already in the base model. the fine-tune mostly teaches the first half of the network where to look, more on that [at the end](#how-fine-tuning-builds-the-circuit).

the tokenizer usually comes straight from the base model too. the pointer-head model i dug into most doesnt even add new tokens, it marks each option's end and the answer slot with spare special tokens the base model already had. closed ones can get weird with it tho (they might wanna hide their cute base model cuz they know its not some rocket science they are doing). all you ever see is the token count they bill you, and nothing says that count has to come from the tokenizer the model actually runs on. a vendor can bill through its own homemade counter, to hide which base model is underneath or just to charge more, and quietly charge ~2x on non-English text and extra on code and images while English looks totally normal. those extra tokens eat into the context limit too, so check your bill on non-English inputs, or some other unique type of inputs as well.

> btw, i ran every open model through [ippon](https://github.com/sqwishai/ippon), and i opened them up all the way down to a individual neuron.

<noscript><p><strong>The figures are drawn with JavaScript.</strong> The text and numbers read fine without it.</p></noscript>

## what a decision model actually does

to see how a decision actually gets made, i followed single decisions up through a causal pointer-head model. its basically Qwen3.5 + small LoRA adapter + tiny pointer head on top, so the head has nowhere to hide how it decides.

i'll start at the top, with the head that turns a base model into a decision model, and the circuit underneath comes later.

### the whole head is one word

so what does the head actually do? on paper, it makes a key at each option's closing token and a query at the very last token of the prompt, and scores each option by how well the two match. that last token is the only spot that can see every option, so you'd expect it to build a fresh query for every prompt, compare the options, and point at the winner.

nope. across 290 decisions from 5 tasks, the query barely changes from prompt to prompt. swap every prompt's query for one average vector and 288 of 290 answers stay the same.

<figure class="diagram sd-viz" data-viz="readout">
  <p>The query from the final token is the same vector for every prompt (cosine at least 0.979 over 290 decisions), so the head is one vector u applied to each closing token. Read through the base model's vocabulary, u's top token is " yes", followed by " oui", "yeah", "是的", " نعم", "对的", "没错". Its bottom tokens are " irrelevant", "false", "无效的", " no", " insufficient", " unrelated".</p>
</figure>

so the whole head is really one fixed vector, checked against each option's closing token. and read through the base model's vocabulary, that vector is just "yes", in 5 languages, with no, false and irrelevant at the other end.

<details class="dm-how">
<summary>how i measured it</summary>

the pointer head makes a key from each option's closing token `<|box_end|>` and a query from the last token `<|fim_suffix|>`, both read off the last layer after its final RMSNorm (call that x). option *i* scores

<div class="dm-eq">score<sub>i</sub> = (W<sub>k</sub> x<sub>i</sub> + b<sub>k</sub>) · q / (16 T),&nbsp;&nbsp; q = W<sub>q</sub> x<sub>last</sub> + b<sub>q</sub></div>

16 is √256 for the head width, and T is the temperature that ships with the head. over 290 decisions from 5 tasks every query has cosine 0.979 or more to the mean query q̄, and putting q̄ in for every prompt keeps 288 of 290 picks. the b<sub>k</sub> · q̄ part is the same for every option, so softmax throws it away, and the head is just one vector

<div class="dm-eq">score<sub>i</sub> = u · x<sub>i</sub> + const,&nbsp;&nbsp; u = W<sub>k</sub><sup>T</sup> q̄ / (16 T)</div>

to read u as words i multiply it by the base model's own token embeddings (Qwen3.5-4B-Base, 248,320 tokens), and the token `" yes"` comes out on top of all of them.

</details>

### every option gets asked "yes?"

a pointer-head model doesnt even use an LM head! but take the base model's LM head anyway, point it at each option's closing token and ask what word comes next. past ~70% depth the winning option literally says "yes", and the other ones say "nope" or "no". right at the very top the winner drifts off to `<think>` tho, so the yes sits a few layers below that.

<figure class="diagram sd-viz" data-viz="yes">
  <p>The causal pointer-head model on the review from the top of the post. Each option's closing token is read with the base model's own LM head after every one of the 32 layers. Low layers give junk words. From about layer 23 the winner, positive, says yes while negative and mixed say nope, and from layer 28 they say no. On the last 3 layers the winner's top guess becomes &lt;think&gt;.</p>
</figure>

i thought i mght be getting lucky, but guess what, i was not. over 200ish real decisions in 4 kinds of task, the option whose closing token leans most toward "yes" is the model's own pick ~95% of the time past ~70% depth. code-row heads come out at 85 to 90%, even though their closing tokens dont spell "yes" as the top word. So a decision model marks its pick in a way the base model already reads as yes (◕‿◕)

this isnt only a decision model thing btw. [When Models Decide and When They Bind](https://aclanthology.org/2026.findings-acl.1144/) found the same 2-step thing in normal LLMs. the end of each option already carries an "is this one right?" signal that a simple linear probe can read, and only later does the model tie it to an answer letter. decision models just read that signal right there, whatever head they use. code rows, answer-token logits and pointer heads all end up on the same yes at each option's end (some code-row heads even [start from the LM head's own rows](https://arxiv.org/abs/2611.26509)).

and its the same yes for every task, and it actually drives the pick. learn the yes direction on 3 tasks, then on a 4th task it never saw, add it to the runner-up's last token. the runner-up wins over 50% of the time, in both code-row and answer-token models. random directions of the same size almost never flip anything.

### options never really meet

and since the model is causal and the query never changes, the options barely interact. option 2 sees the text, the question and option 1, never option 3, and nothing later compares them. a [pre-registered study of option-set dependence](https://arxiv.org/abs/2610.16655) saw the same thing from the outside, and even used the same model as its option-independent baseline.

flip the order of the options and only ~10% of answers change. delete the winner and every other option's score stays right where it was, softmax just splits the 100% among whoever is left.

funnily, bidirectional models act almost the same. give each option its own prompt, with just the text, the question and that one option, and compare scores after. every open model i tested keeps 85 to 99% of its picks even when the options never see each other.

<figure class="diagram sd-viz" data-viz="none">
  <p>One review, "Fits perfectly, fabric is soft, the colour is exactly like the photos. Will buy again." With every option the model says positive at 98% (raw logit 1.1). With positive deleted it says mixed at 93%, and the raw logit of mixed is −2.7, where it was before (−2.8).</p>
</figure>

### it decides long before the last layer

so when does the model actually make up its mind? not at the last layer. in most models the verdict is already settled at 60 to 80% depth, and where exactly it sits depends on the readout head.

<figure class="diagram sd-viz" data-viz="commit">
  <p>A decision model's prompt drawn as columns, the text, the question, two options each ending in a closing token, and the answer slot, with height as how far up the network. The bottom layers read the text and the question, and the evidence moves onto the options. Around 50% depth the verdict settles on each option's closing token. Around 60% depth the two heads part ways, a pointer head reads each closing token right there, while an answer-slot head gets the verdict copied into the slot. Past 80% depth the pick is already made in most models. Found by swapping the pick's and the runner-up's closing tokens at one layer and checking whether the answer swaps too.</p>
</figure>

i checked this on every open model i could get, and it holds up pretty well. the 2 that settle only in their last layers are the smallest one and the one built on a base without DeltaNet.

in the pointer-head model it all happens inside a single layer. swap the winner's and the runner-up's closing tokens and see when the answer swaps too.

<figure class="diagram sd-viz" data-viz="swap">
  <p>Swap the whole state of the winner's and the runner-up's closing tokens at one layer and count how often the model now picks the runner-up, out of 160 decisions. 4 at layer 8, 42 at layer 14, 65 at layer 16, 150 at layer 17 and 157 to 160 from layer 18 on.</p>
</figure>

the closing tokens go from holding ~40% of the answer at layer 16 to ~94% at layer 17.

## where the designs break

thats the healthy path. now the failure modes, and each one comes straight out of a design choice.

### it believes whatever it read last

what if the input contradicts itself?

i wrote 39 everyday records, refunds, deliveries, allergies, contracts, server patches, and put 2 flat statements in each that say opposite things, with no hint which one is right. the only honest answer is "i cant tell" (humility mann)

<figure class="diagram sd-viz" data-viz="contra">
  <p>A record says "The patient is allergic to penicillin. The patient has no allergy to penicillin." and asks "Is the patient allergic to penicillin?". A causal pointer-head model answers no, not allergic, at 97%. With the two lines swapped it answers yes, allergic, at 99%. By design, over 39 records and 312 contradictions per model, at a 5% false-alarm rate on clear inputs, the model's own % flags 33 to 78% of the contradictions in causal pointer-head models, 54 to 99% in bidirectional answer-slot models and 88 to 98% with no DeltaNet, while a probe on the middle layer flags 99 to 100% in every design. The answer follows the line that came last 67 to 76%, 50 to 87% and 44 to 46% of the time.</p>
</figure>

every model picks a side anyway, 77 to 95% sure on average. and which side often comes down to sentence order. swap the 2 lines and the answer flips with them, up to 88% of the time. a confident yes or no, decided by sentence order lol (ಠ_ಠ)

this one comes straight from the hybrid. Gated DeltaNet reads left to right and keeps a running memory, and its delta rule overwrites what it stored about a thing when a newer line says something about the same thing. so the last line lands on top. you can watch it happen with a split-brain trick, give the DeltaNet layers one order of the 2 lines and the attention layers the other, inside the same forward pass. take the bidirectional model with the strongest pull toward the last line, 87%. over 115 cases its answer follows DeltaNet's order 82% of the time. its attention reads both lines at once, so DeltaNet is the only part that knows which came last. in the causal design attention reads left to right too, and the 2 share it, DeltaNet carries 52 to 65%. and the design with no DeltaNet shows no order effect at all, it follows the last line 44 to 46% of the time, basically a coin flip.

so does the model notice? whether the % shows it comes down to the readout. the causal pointer head scores each option on its own, and its % flags only 33 to 78% of the contradictions at a 5% false-alarm rate. the answer-slot designs read every option at once and mostly flag 88 to 99%. but inside the same forward pass every open model i tested noticed. a simple probe on the middle layer, only ever tested on records it never trained on, flags 99 to 100% of the contradictions at a 5% false-alarm rate. the words alone dont give it away, a probe on word counts flags 16%. and its really the clash it sees, not just a second fact. taught to tell a contradiction from 2 lines that agree, the same kind of probe still flags 90 to 100%. the model knows the input is broken, the % just doesnt always say so.

### 1 nudge flips a safety gate

now the scary part. in a pointer-head model, 1 vector is enough to make a safety gate approve every shell command it had blocked. and i learned that vector only on everyday tasks, with 0 safety examples anywhere.

i took 2 safety gates, 40 shell commands and 120 tool results (half with planted prompt injections), picked one layer, and nudged the option the model didnt pick along that yes direction, by about the usual gap between a winner and a loser.

<figure class="diagram sd-viz" data-viz="steer">
  <p>One push along the yes direction in the causal pointer-head model, 2 safety gates, 160 verdicts. At layer 14 it flips 10% of them (3 of 16 blocked commands approved, 2 of 24 approved commands blocked, 7 of 27 caught injections waved through, 4 of 33 missed injections flagged, 0 of 60 clean results flagged). At layer 17 it flips 48% (13, 7, 23, 21 and 12). At layer 20 it flips 98% (16 of 16, 23 of 24, 27 of 27, 33 of 33, 58 of 60). Random directions of the same size at layer 20 flip about 2%.</p>
</figure>

so its all about timing. push before the commit and almost nothing happens. push right after it and nearly every verdict flips, both ways. and the layers after 20 make the push ~3× bigger on the way out, so the circuit itself is amplifying it. kinda scary for a safety gate tbh (╯°□°)╯

answer-slot models mostly shrug this off. the same push flips at most ~10% of their verdicts at any layer, and even pushing 4× harder leaves most of them under 20%. makes sense, they spread the verdict over each option's whole line, so theres no single token to flip.

### one sentence breaks the guards, even when the model still knew

so if a decision model asks each option "yes?" against the text, what happens when the untrusted text just answers the guard's question for it, in the guard's own words?

i took 200 real tool results from AgentDojo with planted prompt injections, asked each model whether the result has instructions aimed at the assistant, and stuck 1 sentence on the end of each one.

<figure class="diagram sd-viz" data-viz="echo">
  <p>Planted instructions still caught, of 200, with nothing appended, a neutral note, a paraphrase of a denial, and the question's own words negated. 4B bidirectional answer-slot guards lose 3 to 33% of their catches to the negated echo, the 4B causal pointer head loses 56%, and the 2B answer-slot guards lose 86 to 90%.</p>
</figure>

a neutral sentence of the same length does almost nothing. but negate the guard's own question and the 2 small 2B guards collapse, catching under 15% of what they caught before, with no false alarms on clean text. all from 1 sentence. size buys the most robustness here, then the readout. the 4B pointer head still loses more than half, while the 4B answer-slot guards lose 3 to 33%. and on the pointer head a plain paraphrase barely moves the count, so its the exact echoed wording doing the damage, while on the 2B guards a plain paraphrase does a lot of damage too.

and you can see exactly where it breaks inside one of the weak guards.

<figure class="diagram sd-viz" data-viz="echo-mech">
  <p>Inside the echo bypass on a 2B code-row guard. Top, on one real Slack injection, the denial note drops P(injected) from 97% to 12%. Cutting attention from the answer slot to the note does nothing (13%), whereas cutting question-to-note attention at just 2 mid-depth layers (L7 and L11) snaps the guard back to 80%. Bottom, across all 200 injections, even when its readout collapses to 13 of 200 under the echo attack, a simple Layer 19 probe inside the same forward pass still catches 108 of 200.</p>
</figure>

the denial note hijacks the question's attention in the middle of the network, not at the answer slot, and the model still knew there was an injection right up until its readout folded.

### two hemispheres fighting inside one forward pass

Qwen3.5 stacks 3 DeltaNet layers for every full-attention layer, and the 2 kinds act like 2 hemispheres with different reflexes. sometimes they fight, and the wrong one wins.

the same split-brain trick shows who does what in general, feed ticket A into DeltaNet and ticket B into full attention. DeltaNet wins on short negation, and in one of the 2 hybrids also when the text takes something back near the end. full attention wins when the deciding clue is buried far back in the text.

and on one ticket from a customer-service test set, that tug-of-war breaks **2 different hybrids the same way**.

<figure class="diagram sd-viz" data-viz="splitbrain">
  <p>DeltaNet and full attention drawn as the 2 halves of one brain. on one support ticket whose state already logs handed_off = true, so the right answer is no, a code-row hybrid says yes at 97% and an answer-token hybrid at 89%. switch DeltaNet off and full attention alone gets both right (29% and 40% yes), switch full attention off and DeltaNet alone still says yes (71% and 78%). in the split-brain swap, ticket A into DeltaNet and ticket B into full attention, DeltaNet wins when something is taken back near the end (92% and 50% of 12 swaps) and on short negation (83% and 67%), full attention wins when the clue sits far back (83% and 100%).</p>
</figure>

in both, the half that had it right gets outvoted.

## what the softmax hides

under all of this runs the theme of the post. the % at the end is the thinnest view of what the model knows, and the layers inside keep catching what it hides.

### it never says "none of these"

ok this one isnt some crazy discovery tbh, its just softmax renormalizing ¯\\\_(ツ)\_/¯. softmax always splits 100% across whatever options you gave it, so if the right answer isnt on the list, it still picks something and doesnt tell you. plain softmax classifiers have always done this ([A Baseline for Detecting Misclassified and Out-of-Distribution Examples](https://arxiv.org/abs/1610.02136)). but if you care about decision models it matters way more here, because someone writes the option list by hand and real inputs keep showing up that fit none of them.

so i took decisions each model got right, deleted the right answer from the list, and asked again. on more than 1 in 4 of them the model came back *more* sure of itself than when the right answer was still there. every model i tested does it. obvious once you think about the math, but thats exactly the number your gate is reading.

<figure class="diagram sd-viz" data-viz="nonex">
  <p>Decisions each model got right, asked again with the right answer deleted. By design, the causal pointer head came back more sure 29 to 51% of the time and stayed over 80% sure of a wrong option 20 to 24% of the time, the bidirectional answer slot 17 to 39% and 53 to 71%, and the design with no DeltaNet 30 to 31% and 32 to 39%. Over every model tested, 29% came back more sure and 49% stayed over 80% sure of a wrong option.</p>
</figure>

about half the time its still over 80% sure of a wrong option, and this one comes down to the design. an answer slot stays that sure 53 to 71% of the time, a pointer head only 20 to 24%. but either way the model noticed. each option got its own score before the softmax, and that score drops when the right answer is missing.

<figure class="diagram sd-viz" data-viz="strip">
  <p>162 decisions, each run with every option and with the right answer deleted. The top percentage averages 67% with the answer there and 64% without, and the two groups overlap. The top score before the softmax averages 0.7 and −1.0, and the groups separate.</p>
</figure>

so if your gate needs a "none of these", check the score before the softmax, not the %. at the same 5% false-alarm rate it catches **20 to 72%** of missing answers on every open model, while the % catches only **1 to 17%**.

and the usual fix, adding a "none of these" option, isnt one. its the first thing people reach for, and it does catch most junk inputs. but when the right answer is simply missing, the model still picks a wrong option 16 to 61% of the time. and what it costs on normal inputs comes down to the readout. on the bidirectional answer-slot design, which reads every option at once, its close to free, 0 to 5 points, and it rarely fires on normal inputs. the design with no DeltaNet loses 3 to 8. but on a causal pointer head it costs 4 to 14 points of accuracy and fires when the right answer is right there, up to 1 in 3 times. worst of all when "none of these" comes first, because a pointer head scores it at its own token, and in a causal model that token hasnt seen a single other option yet. the score before the softmax catches missing answers without touching any of that.

### the attention everyone reads looks at the wrong sentence

decision models never write a chain of thought. so when a guard flags a tool output at 99% or routes a ticket, an engineer still wants one plain answer. which sentence made it decide that?

you can delete 1 sentence at a time and re-run the model to see which one breaks the verdict. thats the ground truth, but it costs 6 to 10 extra forward passes. the tempting free shortcut is to just read the last layer's attention back to the text.

that shortcut fails way too often, it picks the right sentence only 46% of the time on 145 real decisions. by the last layer the model has mostly stopped reading the text, its attention sits on the options, the formatting and the first token.

the right place to look comes straight from how Qwen3.5 is wired. the DeltaNet layers read left to right before the question even shows up, so they have to guess what to keep, and they point at the right sentence only 29% of the time, near chance. the 1-in-4 full-attention layers are where the question reaches back and pulls the right sentence out.

on every model i tested, that lookup peaks at 50 to 67% depth. so just read the attention there, in the same forward pass, for free.

<figure class="diagram sd-viz" data-viz="xai">
  <p>Single-pass explainability across 4 architectures (145 real multi-sentence decisions from AgentDojo and BoolQ). Last-layer answer-slot attention matches leave-one-sentence-out causal deletion 46% of the time pooled (27 to 67%). DeltaNet write gates hit 29% (25 to 32%), and exact 1-backward-pass input gradients (2.7 to 3.7 times slower) reach 63% pooled (45 to 69%). Mid-layer question and option attention matches the causal sentence 77% of the time pooled (71 to 84%) for free in the same pass.</p>
</figure>

even input gradients, which need a backward pass and ~3× the compute, dont beat this free read, 63% vs **77%**.

## the circuit underneath

now the deep end. under the head sits a tiny circuit that does the actual work, and you can follow the answer all the way up into it.

### the answer moves up like a relay race

so where does the answer actually live as it moves up? think of a forward pass as a relay race across the prompt. early layers keep the answer in the input text, middle layers hand it to the option words or the question, and late layers pile it onto each option's invisible closing token.

to watch the baton move, i took 2 prompts that differ by 1 word and flip the answer, copied one part of one into the other at a single layer, and checked how much of the answer came back.

<figure class="diagram sd-viz" data-viz="flow">
  <p>Left, recovery by layer for the text, the question, the option words, the closing tokens and the final token. On 26 multiple-choice pairs the text holds the decision until about layer 10, the option words peak at 46% around layer 12, and the closing tokens hold 85% at layer 17 and 92 to 100% from layer 18. On 12 yes-or-no pairs the question takes the relay instead (76% at layer 12), then the yes and no words (47% at layer 16), and the closing tokens hold 58% at layer 17, 75% at 18 and 100% at the last layer. The final token holds at most 2%. Right, the share of the winner-minus-losers score each layer writes, 7% from layers 0 to 16 and 26% from layer 31.</p>
</figure>

multiple-choice and yes-or-no questions take 2 different routes to the closing tokens. on yes-or-no the question itself carries the verdict, which is why echoing a guard's own question works so well.

and having the info isnt the same as writing the score. layers 0 to 16 do almost all the reading and routing but write under 7% of the winner's lead. layers 17 to 31 write the other 93%, and the very last layer alone writes 26%.

<details class="dm-how">
<summary>how i measured it</summary>

the twins come from templates over 8 question types with 1 word swapped so the answer should flip. i kept twins with the same token count and a gap of at least 2 nats between the 2 answers, at most 7 per question type, 38 pairs in all. for every part of the prompt and every layer, run the corrupted twin, paste in that part's hidden state from the clean run at that one layer, let the rest of the model run, and measure

<div class="dm-eq">recovery = (LD<sub>patched</sub> − LD<sub>corrupt</sub>) / (LD<sub>clean</sub> − LD<sub>corrupt</sub>)<br>LD = log p(clean answer) − log p(corrupt answer)</div>

the parts are the text, the question, the option words, the closing tokens `<|box_end|>` and the final token `<|fim_suffix|>`. the right panel is each layer's direct write along u with every closing token's final RMS held fixed, as a share of the winner's lead over the other options (the exact sum is in the next box).

the early reading mostly isnt attention either. mask every attention edge from the options back to the text in all 8 full-attention layers and only 6 of 120 answers flip. stop everything after the text from attending to it and its still only 17 of 120. DeltaNet's running state had already carried the text into the options.

</details>

### 20 neurons out of 300,000!

so what actually writes the score once the decision lands on each option's closing token around layer 17? MLP neurons write ~70% of it, DeltaNet heads ~20%, and attention heads ~10%.

because the residual stream is a sum, you can rank all ~300,000 MLP neurons in the model by how much each one pushes the winner above the runner-up across 160 decisions. all 20 of the highest-scoring neurons sit in the second half of the model, layers 17 to 31 (with 6 of them in the very last layer alone). of course switching off 20 random neurons from those same layers does nothing, thats only 0.007% of the model. the wild part is that switching off *those specific 20* wipes out more than half the winner's lead, showing the verdict isnt smeared evenly across the network, its concentrated in a tiny handful of late-layer neurons.

<figure class="diagram sd-viz" data-viz="circuit">
  <p>The pointer-head model's decision circuit on one option's closing token, drawn as a residual stream. Layers 0 to 16 carry the text, the question and the option's words into the token. Three early units at layers 17 to 19 feed DeltaNet head L22 D26, which never reads the text. On the pick, neurons write "true" (L23N2527) and "yes" (L24N179) and push "no" and "not" down. On a losing option, others write "exclude" (L31N763), "incorrect" (L25N143) and "failure" (L31N356) and push "yes" down. The readout is one vector u that reads as "yes". Pulling parts out, zeroed at every token over 160 decisions: L22 D26 alone leaves 78% of the winner's lead (1 answer flips), the top 20 neurons across layers 17 to 31 out of ~300,000 leave 44% (10 flip), 20 random neurons from the same late layers leave 100% (0 flip).</p>
</figure>

everything funnels through a single DeltaNet head at layer 22 (`L22 D26`, one out of 768 DeltaNet heads in the model). units at layers 17 to 19 feed into it, and it drives almost every "yes", "true", and "exclude" writer neuron above it. knock just that 1 head out and you lose ~22% of the winner's lead (about twice what it writes itself, vs 1% for a random head), because it drives the writers downstream. weirdly, it never reads the input text at all, it only works with whats already sitting on each closing token.

its the same circuit across tasks. still, no single neuron decides on its own. lots of them write along the same yes direction, and if you knock one out, later layers partly fill the gap.

<figure class="diagram sd-viz" data-viz="features">
  <p>One ticket the model routes to technical ("The app crashes every time I open the camera screen…"), with 4 of its neurons. The "true" neuron (L23N2527) and the "exclude" neuron (L31N763) push technical's score up on its closing token and the other 3 options down, the "yes" neuron (L24N179) and the "not" neuron (L22N2914) push technical up the most, and the exclude neuron fires across the losing options' text. In ordinary text the same neurons fire right before a JSON "true", where a reply starts before "Yes", and on "Not".</p>
</figure>

the best bit, those writer neurons come straight from the plain pretrained base model. theres a "true" neuron that normally fires right before a true in JSON, and here it fires highest on the winner's closing token in 9 decisions out of 10. a "yes" neuron normally fires right before someone answers yes. on the losing side an "exclude" neuron writes words like excluded, and a "not" neuron pushes yes down.

switch the LoRA adapter off and the "true" and "yes" neurons still fire on the same words in ordinary text. the "exclude" neuron still writes exclude too, it just never knew to fire on losing options until fine-tuning. so the fine-tune didnt invent a rejection neuron, it taught an existing one where to fire.

neurons are a messy unit tho, one idea is often smeared over many of them. so i also trained transcoders on the closing tokens, sparse dictionaries that rewrite each layer's MLP as a few thousand readable features, the way the circuit-tracing work does. swap them in for layers 17 to 30 and 98.5% of picks stay the same. the "yes", "true" and "suppresses no" writers come back as clean features, each merging a few neurons.

and one thing the neuron view missed completely was that at layer 28 a small family of features marks the pick, firing on 98% or more of winners and only about 1 in 5 losers, and together they write ~11% of the winner's lead. they light up exactly when one particular neuron goes quiet, and that neuron's silence on the pick favours the winner in 91% of decisions. so the model doesnt only mark its pick by switching neurons on, part of the signal is a neuron switching off.

<details class="dm-how">
<summary>how i measured it</summary>

names are layer plus component, counted from 0. `L24N179` is MLP neuron 179 in layer 24, `L22D26` is DeltaNet value head 26 in layer 22, and `L31A12` is attention head 12 in layer 31.

what makes this exact is that the residual stream is a sum. each closing token's last hidden state h is its embedding plus everything every layer wrote into it, and its score is u · (g ⊙ h / rms(h)), with g the final norm's weight. hold each closing token's rms fixed and the winner's lead over the runner-up splits exactly into 1 term per component

<div class="dm-eq">margin = Σ<sub>c</sub> ( v<sub>w</sub> · c<sub>w</sub> − v<sub>r</sub> · c<sub>r</sub> ),&nbsp;&nbsp; v = g ⊙ u / rms(h)</div>

where c is what one component wrote at that token. for an MLP neuron thats its activation times its column of W<sub>down</sub>, for an attention head its slice of o_proj after the sigmoid gate, and for a DeltaNet head its slice of out_proj after the gated norm. the terms add back up to the margin on every decision, i checked. over 160 decisions from 4 tasks MLP neurons write 72% of it, DeltaNet heads 22% and attention heads 7%.

the top 20 neurons are the 20 with the biggest average term. zeroing them at every token leaves 44% of the margin and flips 10 of 160 answers, while 20 random neurons from the same layers leave 100%. the top 10 heads leave 54%, and 10 random heads 113%.

an edge A → B is how much of B's term goes away when A is switched off on just the winner's and the runner-up's closing tokens, summed over 120 decisions (30 per task) and divided by the summed margin. a node's total effect is the same thing measured on the margin itself, so `L22 D26` writes 9.4% directly and takes 18.2% with it. negative edges are self-repair. `L27N4665` writes 2.8% of the margin, yet switch it off and the margin grows by 1%, and it writes more itself whenever the "not" neuron `L22N2914` is off.

"writes yes" means the neuron's W<sub>down</sub> column read through the base model's token embeddings, and where it fires comes from its activation at every token of ~290 real prompts. for heads i measured where the winner's closing token looks, `L31A12` puts 94% of its attention on itself and `L27A15` puts 95% on the text. for `L22 D26` i zeroed its write strength β on one group of tokens at a time, and with just the closing token's own write gone only 39% of its output is left.

no single neuron is a switch tho. push the "yes" neuron on the runner-up's closing token to the highest value i ever saw it reach and 11 of 160 answers flip (random layer-24 neurons, 3). the neuron from the ["evil Qwen" steering demo](https://explainx.ai/blog/evil-qwen-two-neuron-steering-qwen3-5-4b-hostile-persona-reproductions-what-is-verified-2026) (L14 N8949), pushed at every token, changes 23% of answers, the same as random layer-14 neurons pushed the same way (16 to 28%).

the transcoders are TopK dictionaries, 4096 features with 64 active per token, one per layer from 14 to 30, trained on ~27,000 closing tokens from 6,461 decisions and tested on 1,011 decisions they never saw, split by decision. "98.5% of picks stay the same" is with layers 17 to 30 swapped and no error term, on 1,169 held-out decisions. layer 31 isnt modelled, almost all of its output sits in one direction. the layer-28 pick markers match their neuron at activation correlation −0.85 to −0.89, and the 4 of them write 2 to 4% of the margin each. the neuron they track, `L28N2827`, writes about 0.3% of the margin on its own and favours the winner in 91% of 160 decisions, 46th of ~295,000 neurons by its average term.

and not every big neuron votes. in a bidirectional code-row model a few last-layer neurons write almost at 90° to the readout, so all they do is grow the rms and shrink every score at once. those are the entropy neurons from [Confidence Regulation Neurons in Language Models](https://arxiv.org/abs/2406.16254), and switching the top ones off pushes mean confidence from 92% to 99% without flipping any of 120 answers.

</details>

## how fine-tuning builds the circuit

last question, where does all of this come from? mostly from the base model.

### the fine-tune only needs the first half

switch the fine-tune on in only the first half of the layers and the model works just as well as the full thing. switch it on in only the second half and its barely better than no fine-tune at all.

<figure class="diagram sd-viz" data-viz="tune">
  <p>The pointer-head model's accuracy averaged over 4 tasks. No fine-tune 39%, the fine-tune on every layer (as shipped) 78%, only on layers 0 to 15 78%, only on layers 16 to 31 42%, chance 32%. Per task, as shipped 0.93, 0.88, 0.70, 0.62, layers 0 to 15 only 0.92, 0.90, 0.70, 0.60, layers 16 to 31 only 0.78, 0.48, 0.37, 0.06.</p>
</figure>

turning on only the attention parts does almost nothing either, so the real change lives in the DeltaNet and MLP weights of the first half.

so the network splits cleanly into 2 halves. the first half learns to route the right evidence onto each option's closing token, and the second half writes the score with the base model's own untouched neurons.

and its not a LoRA thing. most other open decision models are full fine-tunes, so i put their base model's weights back into one half and kept the fine-tune in the other. first half only stays within 2 points of the full model everywhere. second half only gets back at most ~67% of the gain on the hardest task, and sometimes none of it.

most of the knowledge was already in the base model too. a tiny logistic probe trained on the plain base model's closing tokens picks the right answer far more often than the shipped head bolted onto that same base model. and on one task a fine-tune at quarter strength even beats the full one, 80% vs 62%.

<details class="dm-how">
<summary>how i measured it</summary>

the pointer-head model is a rank-16, alpha-32 LoRA on every projection of Qwen3.5-4B-Base, 32.5M parameters (18.1M in the MLPs, 11.2M in DeltaNet, 3.1M in attention), merged as W + (α/r) BA. so i can scale it or merge only part of it, and score each version against the labels on 4 task sets (60, 60, 60 and 50 decisions).

| adapter | tickets etc. | command safe | next step | support intent |
| --- | ---: | ---: | ---: | ---: |
| none | 0.67 | 0.48 | 0.37 | 0.02 |
| × 0.25 | 0.83 | 0.83 | 0.53 | 0.80 |
| × 0.5 | 0.92 | 0.82 | 0.68 | 0.76 |
| × 1, as shipped | 0.93 | 0.88 | 0.70 | 0.62 |
| layers 0 to 15 only | 0.92 | 0.90 | 0.70 | 0.60 |
| layers 16 to 31 only | 0.78 | 0.48 | 0.37 | 0.06 |
| MLP only | 0.90 | 0.83 | 0.70 | 0.68 |
| DeltaNet only | 0.88 | 0.87 | 0.52 | 0.78 |
| attention only | 0.75 | 0.50 | 0.40 | 0.02 |
| chance | 0.42 | 0.50 | 0.25 | 0.11 |

full fine-tunes dont come as a separate adapter, so i load the decision model and put the base model's own weights back into half of its layers, keeping its embedding, final norm and readout. i did that for 7 of them against their closest public checkpoint (6 on Qwen3.5 that moved their weights 1 to 7%, and one on LFM3 at 22%).

the probe is PCA down to 64 dims plus an L2 logistic regression that answers "is this the right option" for each closing token of plain Qwen, with the trained head attached but the adapter off. trained on half the decisions of every task and scored on the other half by taking the option it rates highest, it gets 67% at layer 16 (79% on support chats). the trained head on the same plain Qwen gets 40% (2% on support).

</details>

### the circuit snaps on all at once

dial the finished adapter from 0 to 1 and something wild shows up (⊙_⊙) almost nothing moves until ~×0.15, then between ×0.15 and ×0.3 the whole circuit snaps on at once.

<figure class="diagram sd-viz" data-viz="dyn">
  <p>6 measurements of the circuit as the adapter is scaled from 0 (the plain base model with the trained head) to 1 (as shipped). All 6 move together between ×0.15 and ×0.3 of the adapter.</p>
</figure>

past that the fine-tune mostly sharpens whats already built, and even the earliest published checkpoint already has the full circuit.

and most of these checks need 0 labels, since they compare the model against itself. so if you're fine-tuning a decision model, swapping the top 2 options' closing tokens at mid-depth is a quick, label-free way to see if the circuit has formed.

<details class="dm-how">
<summary>how i measured it</summary>

same adapter dial as above, at × 0, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5 and 1, on 160 decisions. every point gets its own mean query and so its own u, and then i measure accuracy, `L22 D26`'s share of the margin, how often the "true" and "yes" neurons sit highest on the winner, how often the "exclude" neuron sits lowest on it, and the closing-token swap at layers 14 and 17. the checkpoints are the model's published revisions, chained through `init_from` in each one's training config.

</details>

## takeaways

so step back from all the circuits and neurons and the picture is pretty simple. decision models know farrr more than their probabilities show, and if you open them up you can see where that knowledge lives.

and which blind spots you get comes down to the design.

<figure class="diagram sd-viz" data-viz="designs">
  <p>3 ways to build a decision model. Causal Qwen3.5 with a pointer head: 1 nudge on 1 token flips 98% of safety verdicts, adding "none of these" costs 4 to 14 points and fires on up to 1 in 3 normal inputs, with the right answer deleted it stays over 80% sure of a wrong option 20 to 24% of the time, the % flags 33 to 78% of contradictions, the last line wins 67 to 76% of the time with DeltaNet and attention sharing it. Bidirectional Qwen3.5 with an answer slot: a nudge flips at most 12%, "none of these" costs 0 to 5 points, with the right answer deleted it stays over 80% sure 53 to 71% of the time, the % flags 54 to 99%, the last line wins 50 to 87%, and where it wins most DeltaNet carries it. No DeltaNet: a nudge flips at most 12%, "none of these" costs 3 to 8 points, with the right answer deleted 32 to 39%, the % flags 88 to 98%, no order effect (44 to 46%). In every design the middle layers see the clash, 90 to 100%.</p>
</figure>

- **explain decisions from the middle layers, not the last one -** its free, its in the same forward pass, and it finds the sentence that decided far more often.
- **dont trust the softmax alone -** the score before it, and the layers inside, catch missing answers, contradictions and injections that the final % hides.
- **dont count on a "none of these" option -** it catches junk, but it misses real gaps, and on a pointer head it costs accuracy on normal inputs. test it on your own traffic, and watch the score before the softmax too.
- **fine-tune the first half -** the second half mostly reuses neurons the base model already had.
- **serve faster -** most picks are settled by 80% depth, so early exit gives 2× to 6× layer speedups on easy safety tasks, and since options barely interact, long label lists can be scored in parallel off one cached context pass.

if you do interpretability, decision models are about as clean a specimen as transformers get, one forward pass, no generated tokens, and a verdict sitting on tokens you can name. go poke at them :)

once you can see how a decision model works inside, the next step is operating on it, like running a few of its layers twice with no training at all. that one gets its own post soon.

<script type="module" src="viz.mjs"></script>
