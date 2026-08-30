# Hey :) — How I Built It with CLAD

I used CLAD as a co-developer throughout Hey, but not as a one-shot generator.

Most of the project was built in the same loop:

```text
make one thing
→ test it in Preview
→ look at what is actually wrong
→ describe that problem
→ let CLAD fix or extend it
→ test again
```

I also kept a living **CLAD Good Prompt Guide** alongside the project. Whenever an iteration taught me something that felt reusable, I asked CLAD to add that lesson to the guide. So the product and the way I prompted CLAD improved together.

This is the condensed version of that process.

---

## 1. I started with one High Five

I did not begin with the full messaging system.

The first prompt only tried to prove one idea: a message should stay locked until the receiver physically High Fives it.

```text
Build the first interaction prototype for High Five Relay.

A received High Five Relay is waiting in front of the user.
The message itself must remain hidden.

The intended interaction is a real high five:
the user raises an open palm and makes contact with the waiting virtual palm.

Do not replace this with a normal UI button or pinch interaction.

When contact succeeds:
- trigger the High Five exactly once
- reveal the message and emoji from the interaction point

Test it in Lens Studio Preview.
```

That gave me the first `Waiting → High Five → Reveal` loop.

The useful lesson was simple: **prove the interaction that makes the product special before building everything around it.**

---

## 2. Webcam testing changed the way I prompted

The first High Five was hard to trigger in Editor Preview.

My early follow-ups were very literal:

```text
It doesn't recognise my gesture.
```

then:

```text
The High Five is still too difficult.
```

and later:

```text
Now it's too fast — the player still needs to actually High Five.
```

Instead of asking CLAD to keep adjusting random thresholds, I started asking it to inspect the actual hand-tracking data and the installed SIK APIs.

```text
I want to physically raise my own hand in front of my webcam and perform the High Five myself.

Inspect the real camera / hand-tracking path first.
Prefer reusing the same production interaction.
```

That led to a much better debugging pattern: separate pose recognition, alignment, depth, and motion instead of treating “the High Five failed” as one vague problem.

This became one of the first substantial additions to the Good Prompt Guide.

---

## 3. I turned the High Five into a reusable gesture system

Once the first interaction worked, I added Finger Heart, Peace, and Thumbs Up.

The important change was not “add three more gestures.” It was defining a shared structure:

```text
Waiting
→ Matching
→ Success
→ Reveal
```

The Relay decides which recognizer and visual to use, while the surrounding message flow stays the same.

Finger Heart was a good example of why I kept testing the real result. It worked for one pose and failed for another. I asked CLAD to log the failed attempt and inspect the tracked joint measurements instead of just loosening every threshold.

That produced another guide lesson: **test nearby wrong poses as well as the correct one.**

---

## 4. I built the web and backend in pieces

I built the companion web before connecting it to anything.

The first version was just:

```text
choose gesture
→ perform gesture
→ add message
→ preview
→ send
```

Then I connected only:

```text
Web → Supabase
```

After that worked:

```text
Web → Supabase → SPECS
```

And only after that:

```text
Web → Supabase → SPECS
→ physical gesture
→ opened acknowledgement
```

This made production problems much easier to isolate.

At one point the deployed web looked like it had sent a Relay, but nothing appeared in SPECS. I asked CLAD to trace one exact Relay ID through the whole stack:

```text
Record the request,
the Supabase row,
and the Relay ID loaded by SPECS.

Do not treat a successful button state as proof.
```

That exposed Vercel configuration and RPC issues without breaking the already-working Lens receiver.

This became another Good Prompt Guide rule: **follow one piece of data across system boundaries instead of guessing where it disappeared.**

---

## 5. The prototype gradually became Hey

Once the pipeline worked, I started making product decisions rather than technical ones.

The companion web gained:

- sender identity;
- conversation history;
- waiting / returned states;
- voice notes;
- invite-based pairing.

The Lens gained:

- one Presence per person;
- conversation history;
- voice playback;
- replies;
- multiple unread queues.

Later I replaced the original shared development receiver with a proper per-installation model:

```text
SPECS installation
→ persistent device_id
→ unique invitation_code
```

Now someone who wants to send you a Hey can enter your code, and the backend routes the message to the correct installation.

The reusable lesson here was to keep the **public code** separate from the **private delivery identity**.

---

## 6. A lot of the visual work came from rejecting bad results

CLAD also built shaders, VFX, gesture visuals, and spatial UI.

Not every result was good.

Some Presence versions looked like blobs or eggs. Some transparent hands still looked like floating plastic hand models. Some recognition guides looked like debug lines.

Those failures changed how I wrote polish prompts.

Instead of:

```text
make it prettier
```

I started writing things like:

```text
The hand still reads as a statue.

Keep the mesh only as a faint silhouette carrier.
Put most of the visible energy into the palm / fingertips.
Check it against the actual Preview background.
```

I also started asking CLAD to perfect one visual first before duplicating it across the scene.

That became another Good Prompt Guide lesson: **visual success has to be judged in Preview, not by whether a shader compiled.**

---

## 7. I used CLAD to extend working systems instead of replacing them

When I added voice notes and SPECS replies, I explicitly asked CLAD to inspect the current architecture first and extend it.

```text
Preserve the existing gesture and delivery flow.

Do not create a parallel messaging system.
```

That kept the message contract, security model, and gesture-open behavior intact while adding voice and replies.

The same principle helped when later features caused regressions. When incoming notifications disappeared after a messaging update, I asked CLAD to find the previous working implementation rather than redesigning it from scratch.

---

## 8. The Good Prompt Guide became part of the project

The Good Prompt Guide started as a small set of prompting notes.

As Hey developed, I kept asking CLAD to update it only when a lesson was supported by something that had actually happened.

Examples that came out of Hey:

- describe the observed problem before suggesting the cause;
- inspect installed APIs instead of inventing them;
- test the real Preview input before adding a mock;
- distinguish compile success from runtime success;
- measure spatial contact by axis and over time;
- test correct and incorrect gesture examples;
- trace one ID across Web → Supabase → SPECS;
- keep public invite codes separate from private routing;
- validate one shader-heavy object before spawning many;
- keep multi-step spatial UI in one stable interaction area.

The feedback loop looked like this:

```text
build Hey
→ discover a useful lesson
→ add it to the guide
→ use the improved guide in later prompts
→ build Hey better
```

That was probably the most interesting part of using CLAD for me: I was not only iterating on the Lens. I was also iterating on the way I worked with the agent.

---

## 9. I even used CLAD to build my demo workflow

Near the end, recording became a problem.

Real gesture recognition was easiest to prove in Webcam Preview, while the visual reveal looked better in Sunlit Room.

Rather than changing production behavior, I asked CLAD to add Editor-only capture controls that replay the same post-recognition visuals without pretending they were real gesture tests.

That let me keep:

- a real webcam clip for gesture recognition;
- clean beauty shots for reveal and VFX;
- the production recognizers unchanged.

---

## What CLAD touched

Over the course of the project, I used CLAD for:

- Lens Studio scene construction;
- TypeScript;
- SIK hand tracking;
- custom gesture recognition;
- spatial interaction;
- Next.js companion web;
- MediaPipe gesture capture;
- Supabase schema and RPCs;
- Vercel deployment debugging;
- per-device invite routing;
- conversation history;
- voice notes and replies;
- Shader Graph and VFX Graph;
- runtime QA;
- Editor capture tools.

---

## What I took away

The best prompts were rarely the longest ones.

Once the project existed, the most useful prompts usually came from looking at the actual result and saying exactly what felt wrong.

The pattern I want to keep using is:

> **human judgement → CLAD implementation → runtime evidence → human judgement again**

For spatial prototyping, that felt much more useful than trying to describe a finished product perfectly before building anything.
