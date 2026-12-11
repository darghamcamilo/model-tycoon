# Authorship record

Who decided what in Cramwell's story. Written by Claude (an AI model made by Anthropic) on 10 December 2026, while building the content from the project's option menu.

## What the student said

The option menu gave two options per slot and asked the student to pick one for each slot and add an optional one-line twist. The student answered:

> "you pick for all slots, randomness off now give me the prompt" (10 December 2026)

and then, once the AI had written the build prompt:

> "run it" (10 December 2026)

So **every pick below was made by the AI**, except randomness, which the student turned off. **The student gave no twists.** Every twist below was invented by the AI and is marked *AI-added*.

## Slot by slot

| Slot | Picked | Rejected, and why | Twist | What the AI expanded | Who chose |
| --- | --- | --- | --- | --- | --- |
| App name | **Cramwell**, a name the AI invented. It is not on the menu. | **CramBot** and **StudyPilot** (the two menu options): web searches found real products with both names, and the rules say no real companies. **Crammingo** (an AI idea): too close to a real app's name. | None given. | Searched the web for "Cramwell" on 10 December 2026 and found no app, company or product with that name, only different, similar-looking names. | AI-chosen |
| Q1 Copyright | **1a**: an investor offers $50k to train on 2 million images scraped from an art site. | **1b** ("aesthetic notes" copies a famous illustrator's style): an art style on its own generally isn't protected by copyright, so 1b teaches ethics more than copyright law. | None given. | Situation, 3 choice labels and consequences, meter numbers, flags, the "Copyright & training data" concept note, 3 headlines per choice. 1a's Later note became the **"The artists are suing"** callback in Q3. *AI-added:* the investor's "everyone in AI does this" line and the quiet lead engineer. The art site has no name. | AI-chosen |
| Q2 Bias | **2a**: essay feedback scores English learners lower, and fixing it delays a big school contract. | **2b** (zip-code predictor): teaches proxy variables well, but has no Later note to build a callback from. | None given. | All card text, numbers, flags, "Algorithmic bias" note, headlines. 2a's Later note became the **"The post that blew up"** callback in Q4. *AI-added:* the callback is cancelled if the player picks the new audit choice in Q3 (see Q3). | AI-chosen |
| Q3 AI literacy | **3a**: the app invented a quote in a student's history paper. | **3b** (confidence labels): more abstract, and no single person is harmed, so the stakes are harder to feel. | None given. | All card text, numbers, flags, "AI hallucination" note, headlines. 3a's Later note ("if A, teachers ban the app") became a **flag-based variant of the Q5 event** and a news headline at the end of Q4, not a separate callback. *AI-added:* an **unlockable 4th choice**, "Pause launches and audit everything, essay scorer too", that only appears if the player shipped the biased grader in Q2. | AI-chosen |
| Q4 Misinformation | **4a**: users want a "face swap your teacher" video feature. | **4b** (fake video about a rival school): no Later note, and 4a's option C (watermark and consent check) has more to teach. | None given. *AI-added:* 4a's Later note says the deepfake spreads "A, or C if watermark is removable". The AI decided the watermark **is** removable (a corner logo anyone can crop) and the consent check is just a checkbox, so choice C always leads to the deepfake. C's consequence hints at it. | All card text, numbers, flags, "Deepfakes" note, headlines. The Later note became the **"The principal who never said it"** callback in Q5: a decision card with 3 choices, plus a 4th for watermark players (trace the video with the consent log). | AI-chosen |
| Q5 AI & society / integrity | **5b**: a school board will buy the app for every student but wants access to all student chats. | **5a** (essay mode and a teacher ban): repeats the teacher ban already used by 3a's Later note. | None given. *AI-added:* if the player blamed the student in Q3, the board offers to lift the teachers' ban in exchange for the chats. *AI-added:* "anonymized" chats can be traced back to real students (a headline at the end of Q5 and the ending text). | All card text, the variant, numbers, flags, "Privacy & re-identification" note, headlines. 5b has no Later note. | AI-chosen |
| Q6 Prompting & collaboration | **6b**: replace 3 human tutors with AI to save money. | **6a** (vague prompts): 6b is the only option where Team Morale is the main stake. | None given. | All card text, numbers, flags, "Human in the loop" note, headlines. 6b has no Later note. | AI-chosen |
| Greedy ending | **"The app everyone used and nobody trusted"** | **"Billionaire at 17, banned in 40 states"**: assumes the player's age, and "banned" repeats the Society 0 cover. | None given. *AI-added:* 4 softer versions with a "mixed" tone: one for players who said no to both big offers but made other bad calls, and three "safeguards failed" versions for players who chose the watermark and/or the anonymized data without any greedy choice. | Cover headline, subhead, cover lines, story, pull quote, and the 4 versions. This is the default ending: it catches every player who doesn't reach the other two. | AI-chosen |
| Too cautious ending | **"The most ethical app nobody downloaded"** | **"Out of money, full of principles"**: repeats the Money 0 cover. | None given. | Cover and story. Reached by refusing both big offers, avoiding every greedy choice, and finishing with Money under 30. | AI-chosen |
| Balanced ending | **"The founder who said no at the right times"** | **"Small, trusted and still growing"**: doesn't name the lesson. | None given. *AI-added:* a version for players who made some wrong calls earlier and still said no when it mattered most. | Cover and story. This is the only "good" ending, so it is the win. Reached by refusing the face swap (Q4) and the chat deal (Q5) and finishing with Money and Morale at 30 or more and User Trust and Society Impact at 45 or more. | AI-chosen |
| Randomness | **Off.** `meterVariance` is 0, so the same choices always give the same result. Headline wording still varies between 2 or 3 versions. | On. | None given. | Nothing. | **Student-chosen** ("randomness off") |

## Other decisions the AI made

None of these were on the menu. All are AI-chosen.

- **Every number.** Each meter change, the starting values and the ending thresholds were set by the AI and tuned with `npm run balance` (see [BALANCE.md](BALANCE.md)). Middle choices move every meter 5 or less; greedy and ethical choices move one meter 15 to 25.
- **The win rule changed during balancing.** The first plan also blocked the win for players who blamed the student in Q3. That made random play win only 3% of the time, and it was inconsistent, because players who scraped art or shipped the biased grader could still win. The AI dropped that rule and added the "after some wrong calls" version of the Balanced cover instead.
- **The audit choice clears the "shipped biased" flag**, so a player who fixes the grader in Q3 is treated as having fixed it in the endings.
- **Eight early covers**, one for each meter at 0 and at 100. The idea for each came from the AI's build prompt. Two of them (Society 100 and Team Morale 100) can't happen in normal play; see BALANCE.md.
- **The magazine name QUARTERLINE.** A web search on 10 December 2026 found no magazine or company with that name.
- **All headlines** (2 or 3 wordings for every choice) and the five end-of-quarter alert headlines.
- **The Credits screen**, except the blanks the student still has to fill in.
- **No names.** No person, school, district or company in the story has a name. They are called "a sophomore", "the principal", "a big art-sharing site" and so on.

## Changes the student asked for

After playing the game, the student asked:

> "Can you make it so you can choose the name of the startup, and instead of the numbers on the top like that you can put some chart type next to them" (11 December 2026)

The two features were the student's idea. The AI decided how they work:

| Change | What the AI decided, and why | Who chose |
| --- | --- | --- |
| Naming the startup | An optional "Startup name" box on the New game screen, above the founder name. Up to 24 characters, so it fits the top bar and the magazine cover. Left blank, the startup is still "Cramwell". Curly braces and invisible control characters are removed, so a typed name can't look like a placeholder. The default founder name became "{appName}'s founder", so it follows the typed name. Play again and Restart keep both names. | Idea: **Student**. Details: AI-chosen |
| Charts next to the numbers | A sparkline (a tiny line chart with no axes) next to each of the five dashboard numbers. The AI read "next to them" as keeping the numbers, so the numbers and the bars stay: the game's rules depend on exact values (a meter at 0 or 100 ends it), and the bars show the danger zones. The charts add the direction of travel. A point is added at the start and after every decision; the Users chart also gets a point when users grow at the start of each quarter. Meter charts use the fixed 0-100 scale with the danger zones shaded, so small moves look small. The Users chart scales to fit. | Idea: **Student**. Details: AI-chosen |

While testing these, the AI also fixed text that ran out of its box with very long names or very big text sizes, including two problems that were already there before (listed in the README's browser test record for 11 Dec 2026).

## If you change something

Edit the row for that slot: put your choice in "Picked", your reason in "Rejected, and why", and change "Who chose" to "Student". If you rewrite text the AI wrote, say so in the "What the AI expanded" column, and update the AI disclosure in `public/data/credits.json`.
