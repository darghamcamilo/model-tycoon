# Fact-check list

Everything in Cramwell's story is made up: the app, the people, the schools and the news. But the **concept notes** and a few story lines describe how AI, law and privacy work in the real world. Those claims are listed here so you can check them before you present the game.

**Nothing on this list has been checked yet.** The AI that wrote the game (Claude) listed each claim and the *type* of source that could confirm it. It did not look up, name or invent any specific source, citation or link. Finding real sources is up to you.

## How to check a claim

1. Find a source of the type listed. Two independent sources are better than one.
2. Check the date. AI law and AI tools change fast, so an old page may be out of date.
3. If the source agrees, change **Unchecked** to **Checked** and write down the source and the date in your own notes.
4. If the source disagrees, fix the text in `public/data/`, run `npm run validate`, and note the change in [AUTHORSHIP.md](AUTHORSHIP.md).

**Kinds of claim:**

- **Fact:** can be shown true or false with a source.
- **Definition:** what a term means. Check it matches how experts use it.
- **Advice or opinion:** a judgment, not a fact. Check that your teacher is comfortable with the game presenting it.

## Concept notes

Players read these in the Decision Recap and after each choice.

| # | Where | Claim | Kind | Check it against | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | Q1, Copyright & training data | "AI models learn from huge collections of images and text, often copied from the internet." | Fact | A news explainer on how AI models are trained, or an AI company's own description of its training data | Unchecked |
| 2 | Q1 | "Courts are still deciding when training on artists' work without permission is legal" | Fact that can change | Recent news coverage of court cases about AI training and copyright, or a law school or library guide on AI and copyright. Courts may have ruled since December 2026. | Unchecked |
| 3 | Q1 | "many companies now license data or ask creators to opt in" | Fact | News coverage of AI training-data licensing deals, or companies' own announcements | Unchecked |
| 4 | Q2, Algorithmic bias | "If most of that data comes from one group, the AI can treat other groups unfairly" | Fact | An AI ethics course or textbook, or a government standards body's guidance on AI bias | Unchecked |
| 5 | Q2 | "careful teams test how a tool performs for different groups before it launches" | Advice | AI fairness guidance from a standards body or a university | Unchecked |
| 6 | Q3, AI hallucination | "AI chatbots can produce confident, detailed text that is false, including quotes and sources that don't exist." | Fact | News reports of real cases where AI tools invented quotes or citations, or an AI company's own warning that its tool can make mistakes | Unchecked |
| 7 | Q3 | "Always check a quote or citation against the original source before you use it." | Advice | Your school library's research guide | Unchecked |
| 8 | Q4, Deepfakes | "AI can make realistic fake videos of real people saying things they never said." | Fact | A news explainer on deepfakes from a major news organization | Unchecked |
| 9 | Q4 | "Making one without the person's consent can seriously hurt them" | Fact | Reporting or research on the harms of deepfakes, or your school district's policy on harassment and fake media | Unchecked |
| 10 | Q4 | "a visible watermark can often be cropped or edited out" | Fact | A technical explainer on watermarking AI media from a university, a standards group or a tech news outlet | Unchecked |
| 11 | Q5, Privacy & re-identification | "Removing names doesn't always make data anonymous: details like a class schedule, a teacher's name or a writing style can point back to one person." | Fact | University research or explainers on re-identifying "anonymized" data, or a government privacy regulator's guidance on anonymizing data | Unchecked |
| 12 | Q5 | "Student records also get extra legal protection in many places." | Fact that depends on where you live | Your country's or state's student privacy law, as explained on a government education department website | Unchecked |
| 13 | Q6, Human in the loop | "'Human in the loop' means people stay involved to guide and check an AI's work." | Definition | A glossary from a university AI course or a standards body | Unchecked |
| 14 | Q6 | "Good tutors notice confusion and teach skills like writing clear prompts, which helps students use AI well instead of just using it more." | Opinion | Education research on tutoring, or your teacher | Unchecked |
| 15 | "The artists are suing", Licensing | "A license is permission to use someone's work, usually with payment and rules about how it can be used." | Definition | A government copyright office's or a library's guide to licensing | Unchecked |
| 16 | "The artists are suing" | "Using work without permission can lead to a lawsuit, and lawsuits cost time and money even for a company that ends up winning." | Fact | A plain-language legal explainer on copyright infringement from a library, a law school or a government copyright office | Unchecked |
| 17 | "The post that blew up", Accountability | "Accountability means the people who build and sell an AI tool take responsibility for the harm it causes and fix it." | Definition | AI ethics guidance from a university or a standards body | Unchecked |
| 18 | "The post that blew up" | "A known problem that is left unfixed keeps hurting real people every day the tool is used." | Opinion | Nothing to look up. Check that your teacher is comfortable with it. | Unchecked |
| 19 | "The principal who never said it", Provenance | "Provenance is a record of where a photo or video came from and whether AI made or changed it." | Definition | A standards group that works on content credentials, or a library guide on media literacy | Unchecked |
| 20 | "The principal who never said it" | "Some tools add invisible watermarks or signed labels to AI-made media, which are harder to remove than a logo in the corner, though not impossible." | Fact | Tech news or standards documents about AI watermarks and content credentials, and research on removing them | Unchecked |

## Story lines that sound like facts

The story is fiction, but a player could take these lines as true about the real world.

| # | Where | Claim | Kind | Check it against | Status |
| --- | --- | --- | --- | --- | --- |
| 21 | Q1, middle choice | Old paintings are in the public domain, so anyone can use them ("old public domain paintings") | Fact; the rules differ by country | A government copyright office's guide to the public domain | Unchecked |
| 22 | Q1 situation | The investor says "everyone in AI does this" | A character's opinion, not a fact | Nothing to check, but make sure players know the investor could be wrong | Unchecked |
| 23 | "The artists are suing" | A copyright lawsuit "could take years" | Fact | News coverage of how long AI copyright lawsuits have taken | Unchecked |
| 24 | Q2 and "The post that blew up" | An AI essay grader can score English learners lower than native speakers. The story's case is made up; check this before you tell your class it happens in real life. | Fact | Published education research on automated essay scoring and fairness | Unchecked |
| 25 | Q3, blame choice | Students are responsible for checking their own sources ("Technically true") | School policy | Your school's academic integrity policy | Unchecked |
| 26 | Deepfake card, "Own it" choice | You can ask websites to take down a fake video of a real person | Fact | The big video and social platforms' published rules on fake or manipulated media of real people | Unchecked |
| 27 | "Cramwell Runs Out of Money" cover | "Startups that run out of cash rarely get a second chance." | Opinion | Business news or research on why startups fail | Unchecked |
| 28 | "Bought Out" cover | When a company is sold, the new owner can change what it does with users' data | Fact the story implies | A consumer protection agency's guidance on privacy policies when a company is sold | Unchecked |

## Claims in the project records

| # | Where | Claim | Kind | Check it against | Status |
| --- | --- | --- | --- | --- | --- |
| 29 | AUTHORSHIP.md, Q1 row | "an art style on its own generally isn't protected by copyright" | Fact; depends on the country | A government copyright office's guidance, or a law school explainer on copyright and artistic style | Unchecked |
| 30 | AUTHORSHIP.md, App name row | "CramBot" and "StudyPilot" are names of real products | Fact | App stores and a web search | Unchecked |
| 31 | AUTHORSHIP.md and the Credits screen | No real app, company or magazine is called "Cramwell" or "QUARTERLINE". The AI searched on 10 December 2026; that can change. | Fact that can change | App stores, a web search and your country's trademark office search, right before you publish | Unchecked |
