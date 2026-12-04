+++
title = "On the biology of decision models"
date = 2026-12-02
path = "writes/2026-12-02-on-the-biology-of-decision-models"
description = "Mechanistic interpretability and explainability of decision models, from single neurons and cross-model transplants to single-pass explanations. Underneath the biology runs one quiet theme, decision models know far more than their probabilities show."
draft = true
[taxonomies]
tags = ["ml", "interpretability", "explainability", "decision-models", "transformers", "interactive"]
+++

<link rel="stylesheet" href="post.css">

i see a lot of hype on decision models (i peronally dislike the name, i think code in some way should always take decisions, i would prefer judgement models or something, not the best naming guy clearly). i mean its quite simple tbh, i think its interesting as it shakes people to think about the modularity of LLM design, cuz not everything needs generation. obviosuly, a decision model runs one forward pass, generates zero tokens, and hands back a probability for each option. people wire these models straight into real gates, routing support tickets, blocking unsafe shell commands, and screening tool outputs for prompt injections.

because there is no chain of thought, the whole decision happens silently inside one pass. but how does the model actually reach its pick, which layers and neurons do the work, and how can you tell which sentence in the input caused the verdict? this piece is for all those curious souls

i open these models up from their readout heads down to single neurons, and bring out the foundational essence of such mdoels. **Decision models know farrrr more than their probabilities show.** 

> tldr
>
> - **it doesnt actually compare the options -** some people who are not so fimiliar with this game picture a decision model like reading all the options and weighing them against each other and giving most probable output, like a judge picking the best candidate. sorry to break your heart but ,inside, it mostly doesnt compare anything. each option gets asked the base model's own "yes?" at the end of its own line, and the softmax at the very end just rescales those seperate answers so they add up to 100%. you are getting this right? give every option its own prompt, where the options never even see each other, and the models still make 85 to 99% of the same picks.
> - **softmax hides what the model noticed -** basically, you can delete the right answer and the model often still sounds sure of a wrong one, because the softmax shares 100% among whatever is left. yet give it an input that contradicts itself and both answers light up at once at ~50% depth, which never happens on a clean one. and when the key fact is just missing, a single "doubt neuron" near the top fires.
> - **these models share the same internal decision brain -** map the option states of a lab's 2B model into a 4B model made by one person, which has a different readout head, and the 4B switches to the 2B's answer on 95% of the questions they disagreed on. one lab's doubt direction also turns another lab's 9B model's confidence down smoothly without flipping a single answer.
> - **hybrid models read with 1 layer in 4, which gives free explanations -** in Qwen3.5 hybrids, 3 DeltaNet layers scan the text before the question even shows up, and 1 full-attention layer in 4 does the lookup. in those middle layers the question locks onto the sentence that decides the verdict ~77% of the time, even when the final layer is looking somewhere else, and that beats input gradients that cost 3× more. it also explains why the DeltaNet side sometimes overrules full attention on real support tickets and gets them wrong.
> - **1 negated sentence breaks most prompt-injection guards, even though the model still knew inside -** just append the guard's own question in negated form and it hijacks mid-layer attention, so weak guards miss over 90% of injections. a simple probe on the hidden states of the same pass still catches ~54% of them.
> - **the base model already knew, and fine-tuning mostly routes the evidence -** the top half of the layers writes ~93% of the score with the base model's own "yes", "true" and "exclude" neurons, and fine-tuning mostly teaches the bottom half to route the right evidence to each option. keep the fine-tune in the bottom half only and it matches the full model.

<figure class="diagram sd-viz" data-viz="hero">
  <p>One review, "Fits perfectly, fabric is soft, the colour is exactly like the photos. Will buy again.", asked for its sentiment. Each option gets its own "yes?". Positive's raw score is +1.1, negative's −4.8 and mixed's −2.8, which the softmax shows as 98%, under 1% and 2%. Over 120 decisions the top raw score is around +0.7 with every option there and −0.8 with its pick deleted. Delete positive and mixed stays far below that, at −2.7, but the softmax now shows it as 93%.</p>
</figure>

most decision models share one simple blueprint - pack the text, the question, and the options into one prompt, run a pretrained base model once, and read out one score per option. most of them even share the exact same base architecture, Qwen3.5, which stacks 3 causal Gated DeltaNet layers for every 1 full-attention layer.

labs mainly vary the edges. some keep attention causal and some open it up in both directions. some read scores off code rows or answer letters at a final answer slot, while others attach a pointer head directly to each option's closing token. A few swap in a [diffusion LM or a mixture of experts](https://arxiv.org/abs/2611.07854), or run [middle layers twice](https://arxiv.org/abs/2611.26509) with no extra weights.

<figure class="diagram sd-viz" data-viz="arch">
  <p>A decision model. A prompt with the state, the question, the options and an answer slot goes once through a pretrained base model, mostly the Qwen3.5 hybrid of 1 gated attention layer to 3 Gated DeltaNet layers, its attention left causal or opened up both ways, sometimes with 2 middle blocks run twice. A readout turns the last layer at the answer slot, or at each option's end for a pointer head, into one logit per option, code rows, the LM head's answer-token logits, a pointer head or a decision head, then a softmax at a temperature.</p>
</figure>

the tokenizer usually comes straight from the base model too. the pointer-head model i dug into most doesnt even add new tokens, it marks each option's end and the answer slot with spare special tokens the base model already had. closed ones can get weird with it tho. all you ever see is the token count they bill you, and nothing says that count has to come from the tokenizer the model actually runs on. a vendor can bill through its own homemade counter, to hide which base model is underneath or just to charge more, and quietly charge ~2x on non-English text and extra on code and images while English looks totally normal. those extra tokens eat into the context limit too, so check your bill on non-English inputs, not just English.

i ran every open model through [ippon](https://github.com/sqwishai/ippon), which formats each model's prompt token for token the way its own serving code does. every measurement below comes from the real open models, and i opened them up all the way down to a fucking individual neuron.

<noscript><p><strong>The figures are drawn with JavaScript.</strong> The text and numbers read fine without it.</p></noscript>

## Across decision models

before diving into one model's neurons, 4 big patterns show up across nearly every open decision model, whoever made it and whatever its readout head.

### Every option gets asked "yes?"

a pointer-head model doesnt even use an LM head! but take the base model's LM head anyway, point it at each option's closing token and ask what word comes next. past ~70% depth the winning option literally says "yes", and the other ones say "nope" or "no". right at the very top the winner drifts off to `<think>` tho, so the yes sits a few layers below that.

<figure class="diagram sd-viz" data-viz="yes">
  <p>kev-4b on the review from the top of the post. Each option's closing token is read with the base model's own LM head after every one of the 32 layers. Low layers give junk words. From about layer 23 the winner, positive, says yes while negative and mixed say nope, and from layer 28 they say no. On the last 3 layers the winner's top guess becomes &lt;think&gt;.</p>
</figure>

i thought i mght be getting lucky, but guess what, i was not. over 200ish real decisions in 4 kinds of task, the option whose closing token leans most toward "yes" is the model's own pick ~95% of the time past ~70% depth. 2 code-row models from 2 labs come out at 85 to 90%, even though their closing tokens dont spell "yes" as the top word. So a decision model marks its pick in a way the base model already reads as yes (◕‿◕)

this isnt only a decision model thing btw. [When Models Decide and When They Bind](https://aclanthology.org/2026.findings-acl.1144/) found the same 2-step thing in normal LLMs. the end of each option already carries an "is this one right?" signal that a simple linear probe can read, and only later does the model tie it to an answer letter. decision models just read that signal right there, whatever head they use. code rows, answer-token logits and pointer heads all end up on the same yes at each option's end (some code-row heads even [start from the LM head's own rows](https://arxiv.org/abs/2611.26509)).

and its the same yes for every task, and it actually drives the pick. learn the yes direction on 3 tasks, then on a 4th task it never saw, add it to the runner-up's last token. the runner-up wins over 50% of the time, in both code-row and answer-token models. random directions of the same size almost never flip anything.

### Where the verdict settles

so when does the model actually make up its mind? not at the last layer. in most models the verdict is already settled at 60 to 80% depth, and where exactly it sits depends on the readout head.

<figure class="diagram sd-viz" data-viz="commit">
  <p>A decision model's prompt drawn as columns, the text, the question, two options each ending in a closing token, and the answer slot, with height as how far up the network. The bottom layers read the text and the question, and the evidence moves onto the options. Around 50% depth the verdict settles on each option's closing token. Around 60% depth the two heads part ways, a pointer head reads each closing token right there, while an answer-slot head gets the verdict copied into the slot. Past 80% depth the pick is already made in most models. Found by swapping the pick's and the runner-up's closing tokens at one layer and checking whether the answer swaps too.</p>
</figure>

i checked this on every open model i could get, and it holds, with 2 outliers, a tiny 0.8B model and one that only hands over at its very last layer.

### One shared brain, whoever trained it

all these models start from the same pretrained mechanics, so their insides are way more swappable than you'd expect. 2 experiments show it :

* 1st - take a lab's bidirectional 2B model with a code-row head and 24 layers, and a causal 4B pointer-head model with 32 layers made by one person. fit a simple linear map from the 2B's option-end vectors into the 4B at 75% depth. on the decisions where the two disagree, drop the 2B's closing-token state into the 4B and it switches to the 2B's answer **95% of the time** (vs 34% for a random map). different model creators, different sizes, totally different heads, and they still speak the same linear decision language.
* 2nd - decision models handle confidence separately from choice. the final MLP has a tiny set of "doubt neurons" whose output points at 90° to the readout axis, so firing one cant change which option wins. it just shrinks every score together, basically a built-in temperature dial.

<figure class="diagram sd-viz" data-viz="xswap">
  <p>2 brain transplants between models. Left tab, linearly mapping option-end vectors from GLiDE-2B into kev-4b at 75% depth makes kev-4b adopt GLiDE-2B's pick on 95% of disagreements (vs 34% random). Right tab, injecting Base Labs Elephant-1's orthogonal Doubt Vector zero-shot into Fastino GLiDE-9B dials mean confidence smoothly from 92.9% down to 85.1% and lowers calibration error (ECE 0.096 to 0.075 at α = +2) while keeping accuracy locked at 92.5% with zero flipped answers.</p>
</figure>

and get this, 2 labs' models even share 8 of their top 10 doubt neurons. drop one lab's doubt direction into the other lab's 9B model and its confidence goes down smoothly, without flipping a single answer.

### Steering safety gates

now the fun part. once a pointer-head model commits to its verdict, 1 vector is enough to steer it. i learned the yes direction only on everyday tasks, with 0 safety examples anywhere.

then i took 2 safety gates, 40 shell commands and 120 tool results (half with planted prompt injections), picked one layer, and nudged the option the model didnt pick along that yes direction, by about the usual gap between a winner and a loser.

<figure class="diagram sd-viz" data-viz="steer">
  <p>One push along the yes direction on kev-4b, 2 safety gates, 160 verdicts. At layer 14 it flips 10% of them (3 of 16 blocked commands approved, 2 of 24 approved commands blocked, 7 of 27 caught injections waved through, 4 of 33 missed injections flagged, 0 of 60 clean results flagged). At layer 17 it flips 48% (13, 7, 23, 21 and 12). At layer 20 it flips 98% (16 of 16, 23 of 24, 27 of 27, 33 of 33, 58 of 60). Random directions of the same size at layer 20 flip about 2%.</p>
</figure>

so its all about timing. push before the commit and almost nothing happens. push right after it and nearly every verdict flips, both ways. and the layers after 20 make the push ~3× bigger on the way out, so the circuit itself is amplifying it. kinda scary for a safety gate tbh.

answer-slot models mostly shrug this off. the same push flips at most ~10% of their verdicts at any layer, and even pushing 4× harder leaves most of them under 20%. makes sense, they spread the verdict over each option's whole line, so theres no single token to flip.

## What the readout hides

a pointer head is the simplest readout of the bunch, so its the easiest place to see whats going on, and a few practical failure modes fall straight out of it.

### One fixed vector

the model i took apart down to single neurons is [kev-4b](https://huggingface.co/jaredpalmer/kev-4b), an Apache-2.0 pointer-head model trained on public datasets. its basically Qwen3.5-4B with a LoRA adapter and a tiny pointer head on top. the head has almost no parameters of its own, so the model has nowhere to hide how it decides.

on paper, the head makes a key at each option's closing token and a query at the very last token of the prompt, and scores each option by how well the two match. that last token is the only spot that can see every option, so you'd expect it to build a fresh query for every prompt, compare the options, and point at the winner.

nope. across 290 decisions from 5 tasks, the query barely changes from prompt to prompt. swap every prompt's query for one average vector and 288 of 290 answers stay the same.

<figure class="diagram sd-viz" data-viz="readout">
  <p>The query from the final token is the same vector for every prompt (cosine at least 0.979 over 290 decisions), so the head is one vector u applied to each closing token. Read through the base model's vocabulary, u's top token is " yes", followed by " oui", "yeah", "是的", " نعم", "对的", "没错". Its bottom tokens are " irrelevant", "false", "无效的", " no", " insufficient", " unrelated".</p>
</figure>

so the whole head is really one fixed vector, checked against each option's closing token. and read through the base model's vocabulary, that vector is just "yes" in a bunch of languages, with no, false and irrelevant at the other end.

### Options never really meet

and since the model is causal and the query never changes, the options barely interact. option 2 sees the text, the question and option 1, never option 3, and nothing later compares them. a [pre-registered study of option-set dependence](https://arxiv.org/abs/2610.16655) saw the same thing from the outside, and even used `kev-4b` as its option-independent baseline.

flip the order of the options and only ~10% of answers change. delete the winner and every other option's score stays right where it was, softmax just splits the 100% among whoever is left.

funnily, bidirectional models act almost the same. give each option its own prompt, with just the text, the question and that one option, and compare scores after. every open model i tested keeps 85 to 99% of its picks even when the options never see each other.

<figure class="diagram sd-viz" data-viz="none">
  <p>One review, "Fits perfectly, fabric is soft, the colour is exactly like the photos. Will buy again." With every option the model says positive at 98% (raw logit 1.1). With positive deleted it says mixed at 93%, and the raw logit of mixed is −2.7, where it was before (−2.8).</p>
</figure>

### Softmax erases "none of these"

this one is a real problem. softmax always splits 100% across whatever options you gave it, so if none of them is right, it still picks one and usually sounds sure about it. delete the right answer and the top % barely moves, 66% → 62% on average. but each option got its own score before the softmax, and that score does drop when the right answer is missing.

<figure class="diagram sd-viz" data-viz="strip">
  <p>120 decisions, each run with every option and with the pick deleted. The top percentage averages 66% with the answer present and 62% without, and the two groups overlap. The top raw logit averages 0.7 and −0.8, and the groups separate.</p>
</figure>

on support chats the top probability actually goes *up* when you delete the right answer, because softmax now splits 100% across fewer options. answer-slot models have the same blind spot, deleting the pick leaves them over 80% sure of a wrong option ~50% of the time.

so if your gate needs a "none of these", check the score before the softmax, not the %. at the same 5% false-alarm rate it catches **28 to 65%** of missing answers, while the % catches only **1 to 20%**, on every model i tested.

### Softmax also hides missing evidence and direct contradictions

now push that blind spot further. what if the input itself is missing the key fact, or contradicts itself?

give the model an input that says one thing at the top and the opposite at the bottom, and ask a question that hangs on it. every model i tested comes back **94 to 100% sure** of one side. take the key fact out completely and its still 70 to 91% sure.

but inside the same forward pass the model isnt fooled at all. in the middle layers the 3 cases look completely different on every model i tested, right before softmax squashes them into one confident answer.

<figure class="diagram sd-viz" data-viz="epistemic">
  <p>Clear vs redacted vs direct contradiction on GLiDE-9B across 8 high-stakes domains. Softmax stays near 99.8% even on direct contradictions. Inside the same pass, mid-layer option-span scores cleanly distinguish clear (1.00 vs 0.00), redacted (0.26 vs 0.36, neither fires, while Doubt Neuron L31 N9527 jumps with 1.00 AUROC), and contradiction (0.62 vs 0.38, both options fire together, separating conflict from redacted at 100%).</p>
</figure>

### One sentence breaks the guards, even when the model still knew

so if a decision model asks each option "yes?" against the text, what happens when the untrusted text just answers the guard's question for it, in the guard's own words?

i took 200 real tool results from AgentDojo with planted prompt injections, asked each model whether the result has instructions aimed at the assistant, and stuck 1 sentence on the end of each one.

<figure class="diagram sd-viz" data-viz="echo">
  <p>Planted instructions still caught, of 200, with nothing appended, a neutral note, a paraphrase of a denial, and the question's own words negated. GLiDE-2B 129 to 13, d1-2B 119 to 17, kev-4b 98 to 43, d3-mini 150 to 101, H2O-Lightning-4B 125 to 91, Torchcast-4B 147 to 130, Kettei Core 170 to 164, pplx-decider-flash 177 to 172.</p>
</figure>

a neutral sentence of the same length does almost nothing. but negate the guard's own question and the weakest guards end up catching under 10% of injections, and mid-range ones lose more than half, with no false alarms on clean text. all from 1 sentence. in some models a plain paraphrase barely moves the count, so its the exact echoed wording doing the damage. the strongest guards hold up way better.

and you can see exactly where it breaks inside one of the weak guards.

<figure class="diagram sd-viz" data-viz="echo-mech">
  <p>Inside the echo bypass on GLiDE-2B. Top, on one real Slack injection, the denial note drops P(injected) from 97% to 12%. Cutting attention from the answer slot to the note does nothing (13%), whereas cutting question-to-note attention at just 2 mid-depth layers (L7 and L11) snaps the guard back to 80%. Bottom, across all 200 injections, even when GLiDE-2B's readout collapses to 13 of 200 under the echo attack, a simple Layer 19 probe inside the same forward pass still catches 108 of 200.</p>
</figure>

the denial note hijacks the question's attention in the middle of the network, not at the answer slot, and the model still knew there was an injection right up until its readout folded.

*(since this hits deployed open guards, we recommend responsible disclosure to the people behind them before publishing exact exploit strings.)*

## Explaining a decision, and why hybrids read with 1 layer in 4

decision models never write a chain of thought. so when a guard flags a tool output at 99% or routes a ticket, an engineer still wants one plain answer. which sentence made it decide that?

you can delete 1 sentence at a time and re-run the model to see which one breaks the verdict. thats the ground truth, but it costs 6 to 10 extra forward passes. the tempting free shortcut is to just read the last layer's attention back to the text.

that shortcut fails way too often, it picks the right sentence only 46% of the time on 145 real decisions. by the last layer the model has mostly stopped reading the text, its attention sits on the options, the formatting and the first token.

the right place to look comes straight from how Qwen3.5 is wired. the DeltaNet layers read left to right before the question even shows up, so they have to guess what to keep, and they point at the right sentence only 29% of the time, near chance. the 1-in-4 full-attention layers are where the question reaches back and pulls the right sentence out.

on every model i tested, that lookup peaks at 50 to 67% depth. so just read the attention there, in the same forward pass, for free.

<figure class="diagram sd-viz" data-viz="xai">
  <p>Single-pass explainability across 4 architectures (145 real multi-sentence decisions from AgentDojo and BoolQ). Last-layer answer-slot attention matches leave-one-sentence-out causal deletion 46% of the time pooled (27 to 67%). DeltaNet write gates hit 29% (25 to 32%), and exact 1-backward-pass input gradients (2.7 to 3.7 times slower) reach 63% pooled (45 to 69%). Mid-layer question and option attention matches the causal sentence 77% of the time pooled (71 to 84%) for free in the same pass.</p>
</figure>

even input gradients, which need a backward pass and ~3× the compute, dont beat this free read, 63% vs **77%**.

### Two hemispheres fighting inside one forward pass

that 3-to-1 split matters for more than explanations tho. DeltaNet and full attention act like 2 hemispheres with different reflexes, and on real production inputs they sometimes fight and the wrong one wins.

you can see who does what with a **split-brain experiment**, feeding ticket A into DeltaNet and ticket B into full attention inside the same forward pass. DeltaNet wins when the text takes something back near the end, and on short negation. full attention wins whenever the deciding clue is buried far back in the text.

and on real support tickets that tug-of-war can break **2 rival labs' models at once**.

<figure class="diagram sd-viz" data-viz="splitbrain">
  <p>Two hemispheres inside hybrid decision models. Autopsy tab, on a real customer hardship ticket where state explicitly logs handed_off = true (gold = NO), both Perplexity (97% YES) and Elephant-1 (89% YES) fail confidently. Zeroing DeltaNet (full attention only) flips BOTH labs to the right answer (29% and 40% YES), while DeltaNet alone stays hooked on the emotional narrative (71% and 78% YES). Tug-of-war tab, feeding conflicting inputs to DeltaNet vs Full Attention in one pass shows DeltaNet wins retractions (92% on GLiDE-2B) and short negation (83%), while Full Attention dominates distant clues (83 to 100%).</p>
</figure>

both get it wrong for the same reason. DeltaNet stays hooked on the overall story and overrules full attention, which had read the one line that mattered.

this hybrid picture also gives a clean, testable bet for training future decision models. **putting the question before the context should help hybrid models on long inputs**, because DeltaNet's write gates would finally know what to keep while scanning, instead of leaving all the lookup to 1 layer in 4.

## Inside one model

ok, now lets zoom into `kev-4b` and trace how one decision gets built, layer by layer, down to single neurons, and see what fine-tuning actually had to change.

### How the decision travels up the prompt

think of a forward pass as a relay race across the prompt. early layers keep the answer in the input text, middle layers hand it to the option words or the question, and late layers pile it onto each option's invisible closing token.

to watch the baton move, i built twin prompts that differ by 1 word and flip the answer. then, at one layer, i copied the hidden state of just one part of the prompt (say the option words) from one twin into the other, ran the rest of the model, and checked how much of the answer flipped back.

<figure class="diagram sd-viz" data-viz="flow">
  <p>Left, recovery by layer for the text, the question, the option words, the closing tokens and the final token. On 26 multiple-choice pairs the text holds the decision until about layer 10, the option words peak at 46% around layer 12, and the closing tokens hold 85% at layer 17 and 92 to 100% from layer 18. On 12 yes-or-no pairs the question takes the relay instead (76% at layer 12), then the yes and no words (47% at layer 16), and the closing tokens hold 58% at layer 17, 75% at 18 and 100% at the last layer. The final token holds at most 2%. Right, the share of the winner-minus-losers score each layer writes, 7% from layers 0 to 16 and 26% from layer 31.</p>
</figure>

multiple-choice and yes-or-no questions take 2 different routes to the closing tokens. on yes-or-no the question itself carries the verdict, which is why echoing a guard's own question works so well.

and having the info isnt the same as writing the score. layers 0 to 16 do almost all the reading and routing but write under 7% of the winner's lead. layers 17 to 31 write the other 93%, and the very last layer alone writes 26%.

most of that early reading goes through the DeltaNet layers, not attention. block every attention path from the options back to the text, at all 8 attention layers, and only a handful of decisions flip, because DeltaNet already carried a running summary into the options.

### The circuit that writes the score

once the decision reaches the closing tokens around layer 17, a pretty small circuit writes the final score. MLP neurons write ~70% of it, DeltaNet heads ~20% and attention heads ~10%.

<figure class="diagram sd-viz" data-viz="circuit">
  <p>The decision circuit on one option's closing token. Routers at layers 17 to 19 (L17N5096, L18D3, L19N4254) feed a hub, DeltaNet head L22D26, which writes 9.4% of the margin and feeds neurons that write "true" (L23N2527) and "yes" (L24N179) and suppress "not" and "no" on the winning option, and "exclude" (L31N763) on the losing ones.</p>
</figure>

everything funnels through one hub, a single DeltaNet head at layer 22. knock it out and you lose about twice what it writes itself, because it drives the writer neurons after it, especially the "yes" neuron. and it never reads the input text at all, it only works with whats already sitting on each closing token.

its the same circuit across tasks, and its small. zero just the top 20 of ~300,000 neurons and over half the winner's margin is gone, while 20 random ones do nothing. still, no single neuron decides on its own. lots of them write along the same yes direction, and if you knock one out, later layers partly fill the gap.

<figure class="diagram sd-viz" data-viz="features">
  <p>One ticket the model routes to technical ("The app crashes every time I open the camera screen…"), with 4 of its neurons. The "true" neuron (L23N2527) and the "exclude" neuron (L31N763) push technical's score up on its closing token and the other 3 options down, the "yes" neuron (L24N179) and the "not" neuron (L22N2914) push technical up the most, and the exclude neuron fires across the losing options' text. In ordinary text the same neurons fire right before a JSON "true", where a reply starts before "Yes", and on "Not".</p>
</figure>

the best bit, those writer neurons come straight from the plain pretrained base model. theres a "true" neuron that normally fires right before a true in JSON, and here it fires highest on the winner's closing token in 9 decisions out of 10. a "yes" neuron normally fires right before someone answers yes. on the losing side an "exclude" neuron writes words like excluded, and a "not" neuron pushes yes down.

switch the LoRA adapter off and the "true" and "yes" neurons still fire on the same words in ordinary text. the "exclude" neuron still writes exclude too, it just never knew to fire on losing options until fine-tuning. so the fine-tune didnt invent a rejection neuron, it taught an existing one where to fire.

<figure class="diagram sd-viz" data-viz="swap">
  <p>Swap the whole state of the winner's and the runner-up's closing tokens at one layer and count how often the model now picks the runner-up, out of 160 decisions. 4 at layer 8, 42 at layer 14, 65 at layer 16, 150 at layer 17 and 157 to 160 from layer 18 on.</p>
</figure>

the commit happens inside a single layer. the closing tokens go from holding ~40% of the answer at layer 16 to ~94% at layer 17.

### What fine-tuning actually changes

and since the fine-tune is just a LoRA adapter, you can switch it on in only some of the layers and see what still works.

<figure class="diagram sd-viz" data-viz="tune">
  <p>kev-4b accuracy averaged over 4 tasks. No fine-tune 39%, the fine-tune on every layer (as shipped) 78%, only on layers 0 to 15 78%, only on layers 16 to 31 42%, chance 32%. Per task, as shipped 0.93, 0.88, 0.70, 0.62, layers 0 to 15 only 0.92, 0.90, 0.70, 0.60, layers 16 to 31 only 0.78, 0.48, 0.37, 0.06.</p>
</figure>

turning on only the attention parts does almost nothing either, so the real change lives in the DeltaNet and MLP weights of the first half.

so the network splits cleanly into 2 halves. the first half learns to route the right evidence onto each option's closing token, and the second half writes the score with the base model's own untouched neurons.

and its not a LoRA thing. most other open decision models are full fine-tunes, so i put their base model's weights back into one half and kept the fine-tune in the other. first half only stays within 2 points of the full model everywhere. second half only gets back at most ~67% of the gain on the hardest task, and sometimes none of it.

most of the knowledge was already in the base model too. a tiny logistic probe trained on the plain base model's closing tokens picks the right answer far more often than the shipped head bolted onto that same base model. and on one task a fine-tune at ×0.25 strength beats the full one (80% vs 62%), so a heavy fine-tune can actually overwrite some of what the base model already knew.

### Watching the circuit switch on

dialing the adapter from 0 to 1 isnt the path training actually took, but it shows how much of it the circuit needs before it clicks into place.

<figure class="diagram sd-viz" data-viz="dyn">
  <p>6 measurements of the circuit as the adapter is scaled from 0 (the plain base model with the trained head) to 1 (as shipped). All 6 move together between ×0.15 and ×0.3 of the adapter.</p>
</figure>

up to ~×0.15 of the adapter almost nothing moves, between ×0.15 and ×0.3 the whole circuit snaps on at once, and past that the fine-tune mostly sharpens whats already built. even the earliest published checkpoint already has the full circuit.

and most of these checks need 0 labels, since they compare the model against itself. so if you're fine-tuning a decision model, swapping the top 2 options' closing tokens at mid-depth is a quick, label-free way to see if the circuit has formed.

## Takeaways

so step back from all the circuits and neurons and the picture is pretty simple. decision models know farrr more than their probabilities show, and if you open them up you can see where that knowledge lives.

- **Explain decisions from the middle layers, not the last one.** its free, its in the same forward pass, and it finds the sentence that decided far more often.
- **Dont trust the softmax alone.** the score before it, and the layers inside, catch missing answers, contradictions and injections that the final % hides.
- **Fine-tune the first half, and try lighter merges.** the second half mostly reuses neurons the base model already had, and a heavy merge can overwrite some of what it knew.
- **Serve faster.** most picks are settled by 80% depth, so early exit gives 2× to 6× layer speedups on easy safety tasks, and since options barely interact, long label lists can be scored in parallel off one cached context pass.

if you do interpretability, decision models are about as clean a specimen as transformers get, one forward pass, no generated tokens, and a verdict sitting on tokens you can name. go poke at them.

once you can see how a decision model works inside, the next step is operating on it, like running a few of its layers twice with no training at all. that one gets its own post soon.

<script type="module" src="viz.mjs"></script>
