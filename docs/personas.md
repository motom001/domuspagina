# Personas

**English** · [Deutsch](personas.de.md)

Every issue and every feature of DomusPagina starts from one of these personas: who needs it, in which situation. They are made up; any likeness to real people is chance. Each persona has a label `persona:<key>` (`.github/labels.yml`) and an entry in the issue forms (`.github/ISSUE_TEMPLATE/`).

## Alex, uses the pages · `persona:alex`

Alex opens the pages of the home on the phone, often in passing: what is due this month, who waters the plants.

- **Wants** one address and one sign-in for everything.
- **Needs** pages that open at once and read well on a small screen.
- **Worries about** private things being visible to others.
- **In Alex's words:** "I just want to look something up."

## Sam, the admin · `persona:sam`

Sam runs DomusPagina at home, on a small server behind a reverse proxy, and is careful, but no security expert.

- **Wants** to put up new pages without building an image or setting up another container.
- **Needs** a way back to the version before, a log, and one folder to back up.
- **Worries about** a page breaking the others, and about keys lying around in files.
- **In Sam's words:** "The ZIP file goes in, the page is up. If not, the old one stays."

## Dana, builds the pages · `persona:dana`

Dana builds small pages, mostly together with an AI assistant, and maintains DomusPagina on the packages of [basis-app](https://github.com/motom001/basis-app).

- **Wants** to change one line and see it live a moment later.
- **Needs** few rules for a page, the log of the page, and made-up data to test with.
- **Worries about** pages that only run on one machine.
- **In Dana's words:** "A folder, a `site.json`, done."
