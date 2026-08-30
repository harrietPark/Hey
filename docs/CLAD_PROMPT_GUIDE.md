# CLAD Good Prompt Guide

> A practical prompting playbook for building SPECS experiences with CLAD, derived from the the reviewed CLAD build examples and build logs.

---

## 0. The Core Principle

A good CLAD prompt does **not** need to tell the AI how to write the code.

It should make the intended experience unambiguous:

> **What does the user see? Where is it? What do they do? What changes? How do we know it works?**

The strongest workflow is not one giant perfect prompt. It is:

```text
Specify
→ Build
→ Inspect the real result
→ Test
→ Describe the observed problem
→ Make one focused change
→ Verify again
```

The prompt should define the experience. CLAD should determine the implementation unless there is a real reason to constrain it.

---

# 1. The 10 Rules

## Rule 1 — Name the project and the important objects

Give the Lens a clear name immediately.

```text
Build a SPECS Lens called High Five Relay.
```

For High Five Relay, use one consistent prefix for app-owned files and objects.

```text
Use the prefix HighFive_ for new SceneObjects, scripts, and generated assets.
Do not rename built-in package objects.
```

This prefix is specific to **High Five Relay**. Do not reuse prefixes from reference projects.

Why this helps:

- easier scene inspection
- easier debugging
- easier asset search
- less confusion between template content and app content
- cleaner prompt logs

---

## Rule 2 — Lock the spatial layout

Do not ask CLAD to guess what “comfortable” or “near the user” means.

Weak:

```text
Put the instructions somewhere easy to see.
```

Strong:

```text
Show the guide as world-space UI.
Place it to the right of the user at chest height,
approximately 1 metre away,
facing the user.
```

Useful spatial properties to specify when relevant:

- world-space / head-locked / surface-attached
- left / right / centre
- chest / eye / waist height
- approximate distance
- wall / table / floor placement
- upright orientation
- whether it follows the user
- whether it persists in the environment

For spatial products, layout is part of the behavior, not visual polish.

---

## Rule 3 — Define the repeating unit once

If the experience contains repeated cards, windows, markers, steps, targets, or labels, define one unit clearly.

Instead of:

```text
Make six different cooking screens...
```

Use:

```text
Each recipe step uses the same world-space window.

Each window contains:
- step number
- short title
- 2–3 short instruction lines
- Next button
```

Then list the content separately.

This gives CLAD a clearer component model and avoids six slightly different implementations.

---

## Rule 4 — Name the interaction explicitly

Use interaction language that maps cleanly to the intended behavior.

Examples:

```text
Pinch the Next button to advance.
```

```text
Pinch and drag a card to move it between zones.
```

```text
Grab the marker and place it on the wall.
```

```text
Look at an object and pinch to scan it.
```

```text
Speak while placing a marker to record the instruction.
```

Avoid vague language such as:

```text
Make it interactive.
```

or:

```text
Let the user control it naturally.
```

Explicit interaction names help CLAD select and reuse the correct interaction patterns.

---

## Rule 5 — List exact content

Do not make CLAD invent content that you already know.

Weak:

```text
Create about six cooking steps.
```

Strong:

```text
Use exactly these six steps:
1. Mise en place
2. Salt the water
3. Soffritto
4. Brown the mince
5. Simmer with tomato
6. Marry and plate
```

The same rule applies to:

- menu items
- modes
- categories
- onboarding text
- state names
- game names
- button labels
- disposal categories
- instruction steps

Use AI creativity where you want creativity. Remove it where you want consistency.

---

## Rule 6 — Define states and transitions

A visually clear prompt can still produce broken UX if state behavior is missing.

Always describe the important transitions.

```text
Start with Step 1 visible.

When Next is pinched:
- hide the current step
- show the next step

Only one step window is visible at a time.

After Step 6:
show a completion state.
```

Useful questions:

- What is visible on launch?
- What happens after the first interaction?
- What is hidden?
- What happens while loading?
- What happens on success?
- What happens on failure?
- Can the user retry?
- What happens at the end?

the project became clearer when explicit Welcome, Idle, Analyzing, Result, and Error behavior was introduced instead of jumping straight into the functional state.

---

## Rule 7 — Reuse working references instead of describing them from memory

If a working project, component, interaction, asset, or visual system already exists, point CLAD to it.

Strong:

```text
Reuse the pairing architecture from the existing working reference project.

Read that implementation first.
Map its architecture to High Five Relay before changing anything.

Reuse proven assets and interaction patterns where appropriate rather than approximating them.
```

This is stronger than:

```text
Make something similar to an existing working reference project.
```

A useful reference prompt should say:

1. what to inspect
2. what should remain the same
3. what should change
4. what should not be copied blindly

Example:

```text
Read the existing working reference implementation first.

Keep:
- proven connection or data-flow patterns
- stable interaction architecture
- reusable UI/state patterns

Adapt:
- project-specific data
- High Five Relay content
- High Five Relay interactions and spatial layout

Do not copy product-specific behavior that does not fit High Five Relay.
```

The goal is to **port architecture, not assumptions**.

---

## Rule 8 — Describe bugs as observations before proposing a cause

One of the biggest lessons from the real build logs:

> **Observed reality is more useful than an unverified diagnosis.**

Weak:

```text
The rotation is wrong. Add 90 degrees on X.
```

Strong:

```text
The wall target should face the user,
but in the runtime view it is facing the floor.

Inspect its actual transform and the placement system.
Find the underlying cause rather than adding an arbitrary rotation offset.

Verify the orientation in Preview after the fix.
```

Another example:

```text
I threw the ball 8 times.
The system detected 7.

The missing bounce is around 5.50–5.70 seconds.
The tracked position appears to reverse direction there.

Inspect the raw positions around that interval
and explain why the bounce detector rejects it.
Then fix the actual detection condition and rerun the test.
```

This style is powerful because it forces the AI to compare its theory with evidence.

---

## Rule 9 — Ask CLAD to inspect and measure, not guess

For geometry, tracking, layout, runtime state, and interaction bugs, explicitly request evidence.

Useful phrases:

```text
Inspect the runtime scene instead of assuming.
```

```text
Measure the actual bounding box before changing the scale.
```

```text
Dump the tracked positions around the failed event.
```

```text
Use the shipped tracker code in the test harness.
```

```text
Check whether the component reference is actually bound.
```

```text
Compare the working and failing cases.
```

```text
Run an A/B test to isolate the cause.
```

the project improved when real trajectories, runtime pixels, bounding boxes, and raw positions were inspected.

the project improved when compile errors were checked against the installed API definitions, component references were read back after wiring, logs were allowed to settle, and failures were isolated with controlled tests.

---

## Rule 10 — End meaningful prompts with verification

Do not stop at:

```text
Fix it.
```

Use:

```text
Test it in Preview when you're done.
```

Better:

```text
Test it in Preview when you're done.

Verify that:
- only one step is visible
- pinch advances exactly one step
- the UI remains world-space at the intended position
- there are no runtime errors
```

For a bug:

```text
After the fix:
- recompile
- run the Lens
- inspect the runtime logs
- reproduce the original failure case
- confirm the issue no longer occurs
```

A successful compile is not the same as a working experience.

---

# 2. The Anatomy of a Strong First-Build Prompt

A useful initial prompt usually contains eight things.

## 1. Name

```text
Build a SPECS Lens called High Five Relay.
```

## 2. User goal

```text
It is an asynchronous spatial messaging experience
where a received message is unlocked by returning a physical gesture.
```

## 3. Spatial layout

```text
Show the incoming Relay as world-space content
in front of the user at a comfortable interaction distance.
Keep the gesture target clearly reachable and readable in Preview.
```

## 4. Repeating component

```text
Each Relay contains:
- sender
- gesture type
- received time
- text or voice message
- optional emoji
```

## 5. Interaction

```text
The user performs the matching gesture
to unlock the Relay.
```

## 6. State logic

```text
Start with the incoming Relay locked.

When the expected gesture is recognized:
- unlock the Relay
- reveal the message
- show its emoji
- play the voice note if present
```

## 7. Exact content + constraints

```text
Initial gesture types:
1. High Five
2. Finger Heart
3. Thumbs Up

Use the SPECS UI Kit where appropriate.
Keep the interaction minimal and spatial.
```

## 8. Acceptance test

```text
Test it in Preview when you're done.

Verify that:
- the Relay begins locked
- the expected gesture unlocks it
- the message appears only after unlock
- there are no runtime errors
```

---

# 3. Master Initial Prompt Template

```text
Build a SPECS Lens called [PROJECT NAME].

[USER GOAL]
It is a [short description of the real task].
The user should be able to [main action] without [important friction].

[SPATIAL LAYOUT]
Use [world-space / head-locked / surface-attached] UI.
Place [main object] [relative position],
at approximately [height / distance],
facing [user / surface direction].

[REPEATING UNIT]
Each [card / step / marker / target] contains:
- ...
- ...
- ...

[INTERACTION]
The user [pinches / drags / grabs / taps / speaks / looks] to [action].

[STATE FLOW]
On launch: ...
When the user ...: ...
While processing: ...
On success: ...
On failure: ...
At completion: ...

[CONTENT]
Use exactly:
1. ...
2. ...
3. ...

[CONSTRAINTS]
- Use ...
- Keep ...
- Do not ...
- Only ...
- Reuse ...

[VERIFY]
Test it in Preview when you're done.

Verify that:
- ...
- ...
- ...
- there are no runtime errors
```

---

# 4. Do Not Use One Prompt Style for the Whole Project

The best prompt changes depending on the stage of development.

There are six especially useful prompt types.

---

# 5. Prompt Type A — Initial Specification Prompt

Use when building the first testable version.

Goal:

> Define the experience clearly without micromanaging implementation.

Example:

```text
Build a SPECS Lens called the project.

The user looks at a real object and pinches to scan it.
The Lens should classify the object into:
Recycling, Compost, Landfill, or Hazardous.

Show a short world-space result in front of the user
and read the verdict aloud.

Flow:
Welcome
→ Ready to Scan
→ Analyzing
→ Result
→ Ready to Scan again

The idle state should make the required pinch interaction obvious.
The analyzing state should prevent another scan.
If recognition fails, show a clear Try Again state.

Use the existing UIKit and interaction packages already installed.

Test the complete flow in Preview when possible
and report anything that can only be verified on device.
```

Notice that it defines **behavior**, not TypeScript structure.

---

# 6. Prompt Type B — Delta Prompt

Once the project exists, stop repeating the whole product brief.

Describe only what should change.

Example:

```text
Add a Back button to the existing recipe window.

Place it to the left of Next.
Use the same visual and pinch interaction style as Next.

Behavior:
- Back goes to the previous step
- hide Back on Step 1
- keep Next unchanged
- only one step remains visible at a time

Do not redesign the rest of the window.

Test Back and Next in Preview when done.
```

This reduces accidental rewrites.

A good delta prompt usually contains:

```text
Change:
Keep:
Do not change:
Verify:
```

---

# 7. Prompt Type C — Reference / Port Prompt

Use when you already have a working system.

Example:

```text
I want to reuse a proven interaction pattern from an existing working Lens.

Before implementing anything,
inspect the working reference project first.

Keep:
- the stable interaction pattern
- any reusable scene or state architecture
- any proven utility code that is genuinely generic

Adapt:
- object names to the HighFive_ prefix
- content to High Five Relay
- gesture interactions to High Five Relay
- spatial messaging states to High Five Relay

Do not copy product-specific screens, labels, assets, or logic
that do not belong in High Five Relay.

First summarize what is safe to reuse.
Then implement the smallest working adaptation.
Test it in Preview when done.
```

Important idea:

> Ask CLAD to **read before it writes**.

---

# 8. Prompt Type D — Debug / Observation Prompt

Use when something is wrong.

Recommended structure:

```text
EXPECTED:
...

OBSERVED:
...

EVIDENCE:
...

CONSTRAINT:
...

TASK:
Inspect the real runtime state and determine the root cause.
Do not patch based only on a guess.

VERIFY:
Reproduce the original case after the fix.
```

Example:

```text
EXPECTED:
Each physical throw should create one hit marker.

OBSERVED:
I threw the ball 7 times.
Some throws create a second false hit after the real bounce.

EVIDENCE:
The duplicate appears while the same ball is still continuously tracked.

RULE:
A tracked run may produce only one wall hit.
The tracker must lose the ball before another hit can be registered.

Please inspect the current debounce logic,
change it to reflect this rule,
and rerun the existing test footage.

Report:
- detected throws
- false positives
- missed throws
```

This is much stronger than:

```text
Fix the bounce detection.
```

---

# 9. Prompt Type E — API / Compatibility Prompt

Use when working with Lens Studio APIs, SIK, camera APIs, RSG, packages, or inherited code.

Do not encourage the agent to rely on remembered API signatures.

Example:

```text
The existing camera code does not compile in this Lens Studio version.

Before changing it:
- inspect the installed package/API definitions
- verify the current CameraRequest and ImageRequest properties
- identify which existing calls are invalid in this version

Then update only the incompatible camera capture path.

Keep editor Preview support if possible.
If device behavior cannot be tested in Preview, state that explicitly.

Recompile and run the Lens after the change.
```

the project showed why this matters: several apparently reasonable APIs or properties were simply not valid in the installed version.

---

# 10. Prompt Type F — Polish Prompt

Polish prompts should still describe behavior, not just taste.

Weak:

```text
Make the buttons feel nicer.
```

Strong:

```text
Add interaction feedback to the existing buttons.

On press:
- briefly shrink
- spring back with a small overshoot
- play a short UI press sound

Keep the current button layout and labels.
Do not change navigation behavior.

The feedback should be noticeable but fast enough not to delay repeated input.

Test the button interaction in Preview after the change.
```

For visuals, references help:

```text
Use the existing Wibble shockwave effect as the reference
for ball-impact feedback.

Inspect how that effect is built first.
Reuse the pattern if compatible rather than approximating it.
```

---

# 11. Prompt Type G — Verification-Only Prompt

Sometimes the most valuable prompt is not “build something.”

It is:

```text
Do not make changes yet.

Run the current experience in Preview and verify:
- launch state
- main interaction
- state transitions
- component bindings
- runtime errors

Inspect the runtime view and logs.

List:
1. what is working
2. what is visibly wrong
3. what is failing in logs
4. what cannot be tested without Spectacles

Then recommend the smallest next fix.
```

This is especially useful after several fast iterations.

---

# 12. What High Five Relay Teaches

The High Five Relay example is useful because the prompt can remove ambiguity around the interaction that matters most.

It can specify:

```text
Project name
→ High Five Relay

Product purpose
→ asynchronous spatial messaging

Repeating unit
→ one Relay

Interaction
→ perform / complete the matching gesture

State rule
→ locked until gesture succeeds

Content
→ sender, gesture, message, timestamp, emoji

Verification
→ test the gesture-to-reveal flow in Preview
```

It does **not** need to prescribe:

- script filenames
- class architecture
- event implementation details
- scene component IDs
- gesture-recognition code before CLAD inspects the available APIs

That is a good default balance.


# 13. What a Multi-Part CLAD Workflow Teaches

the multi-part workflow example demonstrates a different lesson:

> CLAD prompting can describe an **end-to-end product system**, not only a single Lens interaction.

The product contains:

- an instructor recording workflow on Spectacles
- spatial markers
- voice capture
- Supabase storage
- a Next.js companion editor
- brand re-skinning
- automatic palette generation
- WCAG contrast checking
- spatial-preview-aware visual design

For a system like this, do not put the whole product into one implementation prompt.

Break it into independently testable contracts.

Example sequence:

```text
1. Build the instructor recording loop on SPECS.
2. Persist one recorded step to Supabase.
3. Load the recorded steps back into the Lens.
4. Build the companion editor for step text.
5. Add brand configuration.
6. Apply the selected theme to the Lens.
7. Verify the complete round trip.
```

A complex idea is not a reason for a giant prompt.

It is a reason for **clear system boundaries**.

---

# 14. What Runtime-Driven Iteration Teaches

the project provides several high-value prompting patterns.

## A. Read the working reference first

The working reference architecture was inspected and mapped before implementation.

Lesson:

```text
Inspect
→ map
→ adapt
```

is safer than:

```text
copy
→ hope
```

## B. Measure instead of tuning by eye

Tracking accuracy was tested against known trajectories.

Lesson:

When the problem is numerical or physical, ask for a measurable test.

```text
Build a repeatable test case.
Use the real shipped logic.
Compare output to known ground truth.
Report the error numerically.
```

## C. Human observation can be the best prompt input

Examples such as:

```text
I can see every bounce makes that triangle shape.
```

and:

```text
the track must drop before another hit marker
```

were not implementation instructions.

They were **physical rules observed by the user**.

The best debugging prompt often combines:

```text
human observation
+
machine measurement
```

## D. Look at the runtime

Several bugs were invisible from code:

- material rendered white
- targets faced the floor
- torus orientation was wrong
- saved anchors appeared missing
- buttons were non-interactive

Lesson:

```text
Inspect the pixels.
Inspect the runtime scene.
Inspect the bounding box.
Test the actual interaction.
```

Do not let the agent reason forever from source code.

---

# 15. What Project Inspection and Verification Teach

the project adds a complementary set of lessons.

## A. Assess the project before modifying it

The workflow first checked:

- existing scripts
- installed packages
- MCP connection
- CLAD availability
- scene state
- missing credentials

For inherited or partially built projects, a strong first prompt is:

```text
Inspect the current project before changing anything.

Report:
- current scene structure
- existing scripts
- installed packages
- compile errors
- missing references or credentials
- what is already working

Then propose the smallest sequence to reach a working Preview.
```

## B. Compile success is not runtime success

the project initially appeared clean, but settled runtime logs revealed initialization errors.

A better verification request is:

```text
Recompile successfully,
then run Preview long enough for initialization to settle,
then inspect runtime logs.

Do not report success based on compilation alone.
```

## C. Verify component wiring explicitly

A scene can contain the right objects while the references are still wrong.

Useful request:

```text
After wiring the scene,
read back every required component reference
and confirm that none are null before running Preview.
```

## D. Isolate bugs with controlled tests

The intro/interaction issue was solved by comparing the system with the intro enabled vs disabled.

Prompt pattern:

```text
Do an A/B test.

Run once with [feature] enabled.
Run once with it disabled.

Compare logs and behavior.
Use the difference to isolate the cause before rewriting code.
```

## E. Respect Preview vs device boundaries

Some Spectacles behavior cannot be verified in the editor.

A strong prompt says:

```text
Keep Preview testability where possible.

For device-only APIs:
- implement the device path
- keep an editor fallback if appropriate
- clearly list what remains unverified without hardware
```

Do not convert “could not test” into “works.”

---

# 16. Bad Prompt → Better Prompt

| Weak | Better |
|---|---|
| Make a messaging Lens. | Build a SPECS Lens called High Five Relay. Show one locked Relay in world space and unlock it only when the expected gesture is performed. |
| Make it interactive. | Pinch the card to select it, drag while pinching, and release to drop it into a zone. |
| Put it somewhere readable. | Place it in world space, approximately 1 m away at chest height, facing the user. |
| Add around six steps. | Use exactly these six steps: ... |
| Make it like the reference. | Inspect the working reference first. Reuse only the relevant architecture or interaction pattern, then adapt naming, gesture behavior, content, and state flow to High Five Relay. |
| Fix the rotation. | Expected: target upright. Observed: target faces floor. Inspect runtime transform + placement system and find the root cause. |
| Tracking is inaccurate. | On this test clip the hit is consistently high/left. Compare detected impact to ground truth and report error in cm. |
| Fix the code. | Inspect the installed API definitions first, identify invalid calls, update only the incompatible path, recompile, run Preview, inspect logs. |
| Make it prettier. | Keep layout unchanged. Add a 100–150 ms shrink/spring press response and short UI sound; verify repeated presses stay responsive. |
| Done? | Run the full flow in Preview, interact with it, inspect runtime view + logs, and report what remains device-only. |

---

# 17. The Best Iteration Loop

Use this structure for almost every meaningful iteration.

## Step 1 — Observe

Record what is actually happening.

```text
The result panel appears,
but the icon is too small and the text clips after two lines.
```

## Step 2 — Decide

Make the product/UX decision yourself.

```text
I want the icon to be more dominant
and the tip to remain readable without scrolling.
```

## Step 3 — Prompt the delta

```text
Increase the existing verdict icon by about 40%
and move it slightly right.

Keep the panel size and category colors unchanged.

Allow the disposal tip enough text capacity
to avoid truncating valid responses.
```

## Step 4 — Verify

```text
Test all four categories in Preview.
Check layout and runtime errors.
```

## Step 5 — Log the lesson

```text
Observed problem
→ decision
→ prompt
→ result
→ evidence
→ lesson
```

---

# 18. Keep Follow-Up Prompts Small

Once CLAD knows the project, short prompts can be excellent.

Examples from mature builds often look like:

```text
reuse the existing proven interaction feedback pattern
```

```text
add a tappable wall mode so I can debug
```

```text
hide these settings behind a settings button
```

```text
why does it go straight into the game?
it should wait until placement is complete
```

These prompts work **because the project context already exists**.

Do not rewrite the full specification on every turn.

A good rule:

> **Large prompt for a new contract. Small prompt for a known delta.**

---

# 19. When to Be Specific About Implementation

Default:

> Specify experience and acceptance criteria, not code.

However, implementation constraints are useful when they come from a real requirement.

Good reasons to constrain implementation:

```text
No shader.
```

```text
Reuse the existing hit-marker asset.
```

```text
Keep editor Preview support.
```

```text
Do not store credentials in the public repository.
```

```text
Use the already installed UIKit package.
```

```text
Do not modify the working pairing flow.
```

```text
Use Supabase because the companion app already depends on it.
```

Bad reason:

> Micromanaging code structure before CLAD has inspected the project.

---

# 20. Debugging Rule: Observation > Explanation

When you disagree with the AI's diagnosis, push it back toward evidence.

Useful prompts:

```text
I don't think that explanation matches the footage.
Show me the raw data around the failed event.
```

```text
Don't change anything yet.
Compare one working case and one failing case.
```

```text
Can you prove that is the cause from the runtime state?
```

```text
Measure it instead of estimating.
```

```text
The interaction works on Preview but not on device.
Inspect what the device path depends on that Preview does not.
```

This is not adversarial prompting. It is good experimental practice.

---

# 21. Final QA Prompt Template

```text
Do a final QA pass on the current SPECS Lens.

Do not add new features.

Test the complete intended user flow from launch to completion.

Check:

1. Scene
- required app objects exist
- app-owned objects are correctly named
- required references are bound
- template/example content is not interfering

2. Spatial layout
- correct world-space position
- correct orientation
- readable scale
- no accidental overlap

3. Interaction
- primary pinch/grab/tap interaction works
- repeated interactions do not double-trigger
- interaction feedback appears correctly

4. State flow
- launch state is correct
- loading/processing state is correct
- success state is correct
- error/retry state is correct
- reset/replay behavior works

5. Runtime
- TypeScript compiles
- Preview is allowed to settle
- runtime logs contain no relevant errors
- visually inspect the runtime result

6. Platform limitations
- clearly separate what was verified in Preview
  from what still requires Spectacles hardware

Fix only issues necessary for the intended flow.

At the end, report:
- fixes made
- tests performed
- remaining device-only risks
```

---

# 22. Hackathon Prompt Log Template

The prompt log should show **decision-making and iteration**, not only a transcript dump.

```md
## Prompt 01 — Initial Prototype

### Goal
What are we trying to prove?

### Prompt
```text
Exact prompt here.
```

### Result
What CLAD created or changed.

### Verification
- compile:
- Preview:
- interaction:
- runtime logs:

### Observed Problem
What was wrong in the real result?

### Product / Technical Decision
What did I decide should happen instead?

### Follow-Up Prompt
```text
Exact follow-up prompt here.
```

### Outcome
What changed?

### Evidence
Screenshot / runtime log / measurement / test result.

### Lesson
What prompting or design pattern is reusable?
```

For strong CLAD Execution documentation, include the dead ends too.

A correction supported by evidence is often more interesting than a one-shot success.

---

# 23. Prompt Checklist

Before sending a major prompt, check:

- [ ] Did I name what I am building?
- [ ] Is the user's main action clear?
- [ ] Is the spatial location clear?
- [ ] Did I define repeated UI/objects once?
- [ ] Did I name the interaction?
- [ ] Did I list exact content where I know it?
- [ ] Did I define the important states?
- [ ] Did I point to an existing working reference if one exists?
- [ ] Did I separate observations from guesses?
- [ ] Did I include real constraints?
- [ ] Did I say what must not change?
- [ ] Did I ask CLAD to inspect/measure when evidence is available?
- [ ] Did I ask for Preview/runtime verification?
- [ ] Did I distinguish Preview-verifiable behavior from device-only behavior?

---

# 24. Short Version

If you remember only one structure, use this:

```text
NAME IT
What are we building?

PLACE IT
Exactly where does it exist in space?

DEFINE IT
What is the repeated unit / main object?

INTERACT
What physical interaction does the user perform?

STATE IT
What changes before, during, after, and on failure?

LIST IT
What exact content should exist?

CONSTRAIN IT
What should be reused, preserved, or avoided?

OBSERVE IT
What evidence should CLAD inspect instead of guessing?

TEST IT
How will we prove it works?
```

Or even shorter:

> **Experience + Space + Interaction + State + Content + Constraints + Evidence + Test**

---

# 25. Recommended Default Wording

A reliable ending for most build prompts:

```text
Inspect the existing project before making changes
and reuse working project patterns where appropriate.

Implement the smallest version that satisfies the behavior above.

Do not make unrelated changes.

When done:
- recompile
- test it in Preview
- interact with the changed behavior
- inspect the runtime result and logs

If something can only be verified on Spectacles,
state that clearly instead of assuming it works.
```

---

## Development-backed lesson — make UIKit registration timing explicit

When asking CLAD to build a programmatic `FlexLayout`, include the initialization contract in the prompt:

```text
If children are registered with FlexLayout.addItems() during onAwake,
disable autoDiscoverItemsOnStart before adding them.
Otherwise, rely on synchronous auto-discovery and do not call addItems before initialization.

Recompile and inspect startup logs for layout initialization errors.
```

This was confirmed in the first High Five Relay prototype. Calling `addItems()` during `onAwake` while auto-discovery was still enabled compiled successfully but failed at runtime with:

```text
Cannot add items while autoDiscoverItemsOnStart is enabled and the layout is not initialized
```

The reusable prompting lesson is to name both the layout behavior and its lifecycle timing. “Use FlexLayout” alone is not enough to prevent a clean compile followed by a broken Preview startup.

---

## Development-backed lesson — verify the real input path before adding an Editor mock

When a SPECS interaction depends on raw SIK hand data, ask CLAD to test the actual input pipeline before assuming that Editor Preview needs a synthetic hand or a second interaction system:

```text
Keep the production SIK interaction unchanged.

First test whether a real camera or hand-video Preview source makes
HandInputData report a tracked hand, live joints, the required palm state,
and palm positions in the same world coordinate system as the target.

Only add an Editor bridge if that existing data path is proven unavailable.
```

This was confirmed incrementally in the High Five Relay prototype. With SPECS 27 simulation still selected, Lens Studio's bundled real-hand **multimedia video** activated SIK's existing `ObjectTracking3D`-backed `TrackedHand`, produced live joint transforms, and satisfied the same `PalmState.Flat` geometry used by the production detector. That result alone did **not** prove the Webcam source. In a subsequent live test, the active source was read back as `Webcam → MacBook Pro Camera`; presenting a real palm enabled SIK's left-hand owner and produced a live 3D hand position. The interaction still remained locked because the tracked hand was about 22 cm away from the target while the contact radius was 8 cm.

The reusable lesson is to distinguish every **Preview input source** from the **interaction contract**, and then diagnose the input in layers:

```text
active Preview source
→ hand tracked
→ required pose recognized
→ palm center reaches the spatial threshold
→ one-shot product event
```

A prerecorded hand video, Webcam Preview, and an interactive environment are different inputs. Success with one must not be reported as proof that another works. Likewise, “the gesture did not fire” does not prove recognition failed: the hand can be tracked correctly while remaining outside the contact volume. Read back the active Preview mode and inspect live hand state, pose, and distance before deciding whether a bridge or code change is needed.

---

## Development-backed lesson — protect the requested Preview source during QA

When a prompt requires live Webcam verification, make the Preview-source constraint operational rather than implied:

```text
Keep Webcam → [camera name] active throughout the interaction test.
Do not switch to a bundled video or Interactive source unless the test explicitly allows it
and the installed tools can restore the exact Webcam source automatically.
If restoration is not supported, keep Webcam active and report any unverified states.
```

This was confirmed during the High Five Relay polish pass in Lens Studio 5.23.1. The installed Preview tool could read an active `Webcam → MacBook Pro Camera` configuration, but its setter accepted only `Interactive` and `Multimedia`; it could not programmatically select `Webcam` again. A temporary real-hand video was useful for deterministic `FAR`/`APPROACH` evidence, but restoring the live camera required a manual Preview-panel action.

The reusable prompting lesson is to treat input-source restoration as part of the test plan. “Test with webcam” does not automatically prevent a tool from selecting a deterministic clip for secondary QA.

---

## Development-backed lesson — define world-space text readability physically

Replace vague typography requests such as “make it bigger” with a focal distance and a measurable text target:

```text
The text sits about 65 cm from the camera.
Size primary copy for roughly 1.7–2.0 cm world-space glyph height,
add a restrained dark outline or shadow for camera-background contrast,
and verify it in the actual Preview aspect ratio.
```

This was confirmed in the same polish pass. Lens Studio's installed `Text` API documents world-space em height as `size / 43.886` cm. The first increase still rendered near 1 cm high and remained marginal in a 720 px Preview capture; increasing the size to roughly 1.8 cm and adding a dark outline/shadow produced clearly readable sender and time copy without adding a UI panel.

The reusable lesson is to prompt with viewing distance, physical glyph height, and contrast—not an arbitrary font-size multiplier.

---

## Development-backed lesson — diagnose spatial hand contact by axis and time

When webcam hand tracking is recognized but contact still feels unreliable, ask CLAD to preserve the intended contact volume and collect more specific evidence before enlarging it:

```text
Log the tracked palm's horizontal, vertical, and depth offsets from the target separately.
Inspect pose-state dropouts and frame-to-frame palm travel near contact.

If the palm crosses the existing contact volume between valid samples,
use swept contact testing across those samples rather than enlarging the radius.
Use short visual hysteresis for one-frame tracking loss, but never unlock from stale data.
```

This was confirmed during the High Five Relay webcam refinement. A single Euclidean distance made the miss look like a generic proximity problem. Axis-separated telemetry showed that the tracked palm was often already within roughly 1–3 cm in depth and horizontally close, but about 17 cm too low. Earlier logs also showed rapid `VERY_CLOSE → APPROACH → NO_HAND` changes near the target. The useful fixes were therefore clearer alignment feedback, state hysteresis for visual continuity, and segment-to-sphere testing that preserves the 8 cm contact contract when webcam sampling skips across it.

The reusable lesson is that spatial interaction reliability has at least three distinct failure modes:

```text
pose recognition stability
→ screen/world alignment by axis
→ temporal sampling across the contact volume
```

A larger radius hides all three and can introduce premature triggers. Diagnose them independently first.

If live telemetry then proves that webcam X/Y alignment is stable while absolute depth repeatedly jumps or tracking disappears near the camera, specify a narrowly scoped Editor bridge instead of changing production interaction geometry. Do not make planar alignment or a short dwell sufficient by itself: that turns “show an open palm” into the activation gesture and can make the Relay unlock before the player performs a High Five.

```text
In Editor webcam mode only, use two stages:
1. A real PalmState.Flat hand overlaps the visible palm in X/Y long enough to arm.
2. The tracked wrist then makes a camera-relative forward strike over multiple frames.

Use the palm center for target alignment/contact and the wrist for stable motion deltas.
Require a minimum forward displacement and reject motion dominated by sideways drift.
Keep the production Specs palm-contact detector unchanged.
Log which acceptance path fired so webcam validation is never confused with hardware validation.
```

This was confirmed by the next High Five Relay iteration: a 0.12-second aligned-palm dwell made activation feel immediate because no reciprocal strike was required. Replacing the dwell with an armed, multi-frame, camera-relative wrist push restored the intended social contract while still compensating for noisy webcam depth. The fallback must not introduce a click, pinch, button, or synthetic hand.

For webcam depth, do not require every positive strike sample to be consecutive.
Accumulate small camera-relative forward steps during a short armed window, decay the
accumulator when the hand moves backward, and reject large tracking jumps. This preserves
the intentional push while tolerating the one-frame depth reversals common in webcam hand
tracking. This was confirmed when a consecutive-frame gate repeatedly re-armed on a stable
real palm, while the bounded accumulator accepted an 8 cm forward Preview strike exactly
once and still did not accept a stationary visible hand.

When the webcam hand is small because it is farther from the camera than the virtual target, raw world-space X/Y offsets are also perspective-biased. Prompt CLAD to separate projected alignment from physical motion:

```text
In Editor webcam mode, project both the tracked palm center and target into normalized camera space.
Use that screen-space difference for left/right and up/down alignment.
Evaluate depth eligibility and the required forward High Five strike separately.
Keep production Specs contact entirely world-space.
```

This was confirmed when a far webcam palm looked close to the target in the camera image but its world-space Y offset was tens of centimeters. Moving the Editor target to chest height and comparing projected centers reduced the observed alignment metric from `1.42` (outside) to `0.83` (armed), while a stationary aligned palm still did not unlock the Relay. The reusable lesson is that camera projection, depth eligibility, and intentional forward motion are three separate signals; combining them into one Euclidean distance unfairly penalizes small/far webcam hands.

---

## Development-backed lesson — require normalized gesture evidence and negative controls

When extending a Relay beyond built-in SIK states, ask CLAD to verify the installed package first and make recognition criteria measurable:

```text
Check whether the installed SIK version exposes a named recognizer for each requested gesture.
If it does not, classify the pose from tracked joints without inventing an API.

Normalize distances by palm width, use joint-angle/extension relationships,
and express directional gestures relative to the camera rather than world-up alone.
Require a short continuous hold plus a small tracking-loss grace window.

For every gesture, run one positive example and at least one wrong-gesture negative control.
Log the normalized evidence, hold progress, requested Relay type, and one-shot unlock count.
```

This was confirmed while adding Finger Heart, V / Peace, and Thumbs Up to High Five Relay. The installed SIK exposed tracked finger joints and `PalmState`, but not named recognizers for those three poses. Palm-width-normalized tip gaps, joint straightness/folding, and camera-relative thumb direction produced Editor-testable classifiers. A 0.46-second hold removed transient matches, while a Victory-hand negative control did not unlock Finger Heart, Thumbs Up, or High Five.

The reusable lesson is that a successful gesture demo is not enough. The prompt should require both a positive match and proof that a visually adjacent wrong pose remains locked.

For webcam-driven custom poses, require evidence for **failed attempts**, not only successful matches:

```text
While the requested gesture is selected, periodically log the best tracked hand's
normalized feature values even when the classifier returns false.
Use that evidence to identify which specific gate rejects the user's real pose.

Model normal pose variants geometrically instead of relaxing every threshold.
For finger-to-finger contact, measure the relevant fingertip against the other
finger's distal segment as well as tip-to-tip distance, then keep independent
folded-finger constraints to reject unrelated open-hand poses.
```

This was confirmed when Finger Heart worked on one reference pose but failed for the user's webcam pose. The original classifier logged evidence only after a successful match and required coincident thumb/index tips plus all three other fingers to pass one strict folded test. Negative-attempt telemetry exposed the actual normalized gaps. Measuring thumb-to-index-distal-segment distance, accepting two of three curled base fingers while rejecting poses with more than one extended base finger, and retaining the continuous hold made the classifier robust to the common crossed-tip and side-contact variants. The bundled hand-gesture clip first remained locked on the open-hand frames, then matched the actual Finger Heart and produced exactly one unlock.

---

## Development-backed lesson — name the backend provider before configuring it

In a SPECS project, “Supabase” can mean either Snap Cloud or a standard
Supabase.com project. Require the prompt to identify the provider before login,
migrations, or client configuration:

```text
Backend provider: Snap Cloud or standard Supabase.com.
Confirm the dashboard domain, project ref, CLI profile, and API hostname before mutation.
Do not reuse projects or credentials discovered under the other provider.
```

This was confirmed during the High Five Relay backend foundation. Snap Cloud
used `cloud.snap.com`, the `snap` CLI profile, and `snapcloud.dev` endpoints,
while the intended standard project used `supabase.com`, a separate `supabase`
CLI profile, and `supabase.co`. Treating them as one account surfaced unrelated
projects and blocked setup. An explicit provider checkpoint prevents accidental
project selection and keeps public credentials aligned with the intended host.

---

## Development-backed lesson — define receive and acknowledgement as separate events

For a gesture-gated message, ask for the delivery lifecycle explicitly instead
of treating “the Lens received it” and “the user opened it” as the same event:

```text
Define which unopened Relay is selected when several exist.
Keep the Relay unread while its gesture target is waiting or matching.
Set opened_at only from the existing one-shot gesture-success transition.
Make acknowledgement idempotent so a lost response can be retried safely.
Verify the public client can use the narrow receive/open operations but cannot
directly SELECT or UPDATE the underlying table.
```

This was confirmed while connecting the companion web to the SPECS prototype.
The Lens polls for the oldest unopened Relay using a receiver-code-scoped RPC,
maps it into the existing reusable gesture state, and calls a separate idempotent
open RPC only after `consumeRelaySuccess`. Direct anonymous table SELECT remains
denied. Separating delivery from acknowledgement preserved the physical gesture
as the product's unlock boundary and made network retries safe.

---

## Development-backed lesson — define the completion gate for continuous queues

When asking CLAD to turn a one-message prototype into a continuous receiver,
specify both how long revealed content remains readable and which asynchronous
conditions must finish before the next item can load:

```text
Keep one Relay active through gesture success, reveal animation, and a readable hold.
Complete it only after the reveal has finished and the backend acknowledgement is confirmed.
If acknowledgement fails, keep the current Relay and retry idempotently; do not advance.
Only after local cleanup may polling resume for the next oldest unopened Relay.
```

This was confirmed while implementing the SPECS continuous Relay loop. Gesture
success and `opened_at` acknowledgement complete on different timelines. Gating
cleanup on both prevented a fast animation from dropping an unacknowledged Relay,
while an explicit eight-second readable hold prevented the next notification from
replacing the message before the receiver could read it.

---

## Development-backed lesson — require one correlation ID across production boundaries

For a deployed companion-to-Lens flow, a successful button animation is not
end-to-end evidence. Ask CLAD to trace one unique identifier through every boundary:

```text
Use the deployed site and its production configuration.
Record the request endpoint, HTTP status, request body, and response body.
Query the exact created row and record its server-generated timestamp.
Require the Lens log to load that same Relay ID.
After the physical gesture, require that same row's opened_at to change exactly once.
Treat a missing browser session or unperformed physical gesture as an incomplete test.
```

This was confirmed while debugging the deployed High Five Relay sender. Vercel had
no Production Supabase variables, so the browser failed before any network request;
after configuration, the first real server request exposed a PostgreSQL ambiguity
inside the send RPC that local UI state could not reveal. Correlating the request,
database row, and SPECS `REMOTE_RELAY_LOADED` log by one UUID proved exactly how far
the Relay travelled and kept the remaining physical-interaction gap explicit.

---

---

## Development-backed lesson — separate public pairing handles from private delivery routes

For a no-login companion experience, the shareable identifier, local person
identity, and backend delivery destination should be named as separate contracts:

```text
Let the URL carry a short public invite code.
Generate a stable random sender ID per browser and persist it locally.
Resolve invite code → private receiver destination only in a narrow server/RPC path.
Scope conversation history to both invite code and sender ID.
Verify two fresh sender IDs cannot see each other’s history.
Never return the private receiver destination to normal product UI.
```

This was confirmed while evolving Hey from a one-off sender into a companion
conversation. Two independent UUIDs paired through the same fictional invite became
separate stored Presences and received isolated histories, while both Relays still
reached the unchanged private Specs receiver capability. Direct anonymous table reads
remained blocked, and the browser-facing responses contained the invite code but
not the internal receiver code.

---

## Development-backed lesson — define bounded history without starving unread work

When a spatial conversation needs both unread encounters and opened history, a
simple “latest N rows” query can violate the product queue contract. Ask CLAD to
make the bounded selection priority explicit:

```text
Return a bounded receiver-scoped snapshot.
Include oldest unread items first so no pending gesture can be starved by history.
Fill remaining capacity with the most recent opened items for the thread.
Preserve oldest-first interaction order after grouping by person.
Verify the limit cannot hide an older unread item behind newer opened messages.
```

This was confirmed while implementing the Hey Presence snapshot RPC. Selecting
the newest 100 Relays was safe for rendering history but could permanently omit
an older unopened Relay once a conversation grew past the bound. Prioritizing
oldest unread rows first preserved delivery correctness while keeping the Lens
payload bounded and the opened memory trail recent.

---

## Development-backed lesson — validate one transparent hero before multiplying it

For shader-heavy spatial identity systems, make the visual checkpoint order part
of the prompt rather than asking for a whole populated scene at once:

```text
Render one known-color hero instance against the actual Preview room first.
Inspect both an isolated object view and the wearer camera view.
Check transparency, edge color, silhouette, and motion at two timestamps.
Only after that instance passes should the data-driven multi-person spawn be restored.
```

This was confirmed during the ethereal Presence redesign. The first blue aura
compiled and had a Fresnel rim, but object-only rendering revealed a grey,
premultiplied-looking core and insufficient hue separation. Correcting that single
instance before restoring twelve contacts prevented the unfinished surface from
being multiplied across the room and made the final multi-contact inspection a
layout/performance check instead of a shader-debugging session.

---

## Development-backed lesson — transparency alone does not make a mesh feel ghostly

When an anatomical helper mesh must remain readable without looking like an
ordinary object, ask CLAD to test its compositing and visual hierarchy explicitly:

```text
Keep the original mesh only as a faint silhouette carrier.
Use light-only/additive compositing so it does not darken the real room.
Put most visible energy into the gesture's meaningful points, not the full anatomy.
Inspect against the actual wearer-camera background; an isolated black render is secondary.
If the silhouette still reads as a statue, reduce the carrier before adding more effects.
```

This was confirmed during the unread-gesture refinement. A low-alpha hand using
normal transparency still occluded the webcam room and retained a mannequin-like
mass. Switching the carrier to additive compositing, reducing its core density,
and moving the strongest light into the High Five palm ring and Finger Heart
fragments changed the read from “transparent hand model” to “gesture trace.” The
room-view checkpoint was decisive because the same material looked substantially
different against an isolated black background.

---

## Development-backed lesson — extend message metadata without bypassing delivery authorization

When adding voice or other media to a working message pipeline, ask CLAD to
separate the binary-transfer contract from the message-delivery contract:

```text
Keep the existing message row and secure send/receive RPCs as the authority.
Upload media to a dedicated size- and type-limited storage path.
Store only the resulting path, duration, content type, and reply linkage on the message.
Require the send/reply RPC to validate the original conversation and media path shape.
Keep direct anonymous message-table SELECT/INSERT/UPDATE blocked.
Make retries idempotent by reusing the same message ID and storage path.
```

This was confirmed while adding two-way voice to Hey. Treating voice as an
additive Relay payload preserved the working gesture/opened contract, while a
separate restricted WAV bucket handled bytes. Specs replies were authorized by
the original Web Relay plus receiver code, so the sender destination could be
resolved automatically without exposing service-role credentials or enabling
anonymous table writes.

---

## Development-backed lesson — keep multi-step spatial UI on one invariant surface

When a compact spatial interaction changes state, make the fixed visual anchor
and event boundary explicit:

```text
Create one persistent world-space card at a fixed comfortable focal position.
Replace content inside that card for each state; do not append new controls at
new world positions. Keep every primary action in the same interaction band.
After a button reveals the next controls, defer enabling them until the original
pinch/release has completed so one gesture cannot activate two states.
Verify Incoming, choice, recording, ready, sent, and dismissal in Preview.
```

This was confirmed during the Hey reply-composer redesign. Reparenting Reply
under the reveal card removed the accumulating vertical stack, while a short
enable delay was required because the same trigger-up that opened the method row
could otherwise immediately activate a newly revealed option. The reusable rule
is both visual and behavioral: one spatial anchor, one state at a time, and a
clean interaction boundary between states.

---

# 26. Final Principle

The goal is not to become good at describing code to CLAD.

The goal is to become good at describing **an experiment**.

A strong spatial prototyper provides:

- the problem
- the desired behavior
- the physical intuition
- the product decision
- the success criteria

CLAD provides:

- implementation speed
- API/tool knowledge
- scene construction
- iteration
- measurement
- debugging support

The best loop is:

> **Human judgement → CLAD implementation → runtime evidence → human judgement again.**

That is the prompting pattern worth reusing.
