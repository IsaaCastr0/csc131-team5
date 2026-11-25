# Self-grill: is this just Strava?

Questions I asked myself before writing the spec, with the answer I picked. Any of these can be overturned by the group; they are decisions, not facts. Nothing here is backed by user research yet. The last section says how to check the big ones cheaply.

**1. Isn't this just Strava?**
The recording part is, and that's fine: every running app records runs. The difference is the question the app answers when you open it. Strava answers "what did I do, and who saw it?" (a record plus a social feed). HealthTrack answers "what should I run today, and is it working?" The home screen is one run, already decided, with one button. No feed, no followers, no kudos.

**2. Who is it for?**
People who already run 1 to 5 times a week, want to get faster or go longer, and don't want a social network or a $20/month coach. Plus total beginners, through run/walk sessions. College students are the first users because the group can actually reach them, watch them use it, and change things the same week.

**3. Why would someone open this instead of Strava?**
Three reasons, in order:
- **Today card.** You never have to plan. It says "Intervals, 6 × 400 m, ~32 min" and why ("your hard day this week; Tuesday felt easy, so paces moved up 2%").
- **It adapts.** After each run you tap how it felt (5 options, one tap). Two hard runs in a row and the next hard session turns easy. Miss your key session and it moves to your next run day instead of piling up guilt.
- **Ghost runs.** Run a route you've run before and the app silently races your best time there: "6 s ahead". This needs no friends, no segments, no leaderboard, and it's the feature people will show each other.

**4. The teammate's pitch said "exercise plans for sprinting or stamina". Keep that?**
Yes, it's the best part of the original idea, so it becomes the center. Three goals: **Get faster** (intervals, tempo, strides), **Go longer** (long runs, hills, tempo), **Run consistently** (easy runs, run/walk for beginners). Each is a 6-week block with a lighter week 4 and a benchmark run at the end of week 6, so the block ends with a number: "your mile went from 9:42 to 9:05".

**5. "AI" plans like the video's paywall?**
No LLM. Plans and adaptation are plain, deterministic rules. They're cheaper, they work offline, they're testable, and the group can explain every decision in a presentation. The screen can still say "adaptive".

**6. Accounts, servers, social?**
None in v1. All data stays on the phone. That's a feature (privacy is a known Strava complaint: their heatmap exposed military bases), and it removes a backend that would eat the semester. Sharing is a designed image card, with the first and last 150 m of the route trimmed so it never shows where you live.

**7. GPS tracking could eat the whole project. How do we stop that?**
Use the phone's location API with three simple filters (drop inaccurate fixes, drop impossible jumps, ignore jitter while standing). Draw the route as a clean line, not on map tiles, so there's no map SDK, no API key, and it matches the monochrome design. Build a demo GPS source that replays a route, so every screen can be developed and demoed indoors, in a browser, or in the iOS Simulator.

**8. Design?**
Match the reference video: near-white background, white rounded cards, black pill buttons, huge bold numbers, a 30-day pill grid, small grey charts, a floating pill tab bar, and frosted-glass sheets that rise over a dimmed screen. Make it better in three places. The live-run screen goes black (readable in sun, easy on battery, clearly "you're recording"). Every tile opens a sheet that explains the number in a sentence. Color carries meaning: green only means on-target or improved, and blue only marks today.

**9. Is the paywall real?**
The UI is real and the purchase is simulated (the footnote says so). Pro gates three extras that exist: ghost runs, longer race estimates (10K and half), and share-card styles. The core coach stays free. That gives the group a believable business-model slide without App Store work.

**10. What platform?**
Expo (React Native + TypeScript). One codebase runs on any iPhone through Expo Go (no Xcode), in the iOS Simulator for anyone with Xcode, on Android, and in a web browser. That matters for a group where not everyone owns a Mac.

**11. What could kill it?**
- Background tracking: in Expo Go, iOS stops GPS when the screen locks. v1 keeps the screen awake during a run and offers a pocket lock. A development build with background location is the first upgrade.
- Nobody wants a coach: test it (below) before polishing more.

## Cheapest checks before building more

1. Ask 5 classmates who run what they did on their last 3 runs and how they decided. If most say "I just ran whatever", the Today card has a real job.
2. Give 3 people the app with sample data and ask them to "start today's run". Time it and watch where they hesitate.
3. Ask Strava users what they'd lose if they deleted it. If the answer is "my friends' feed", HealthTrack isn't competing for that, which is fine.
