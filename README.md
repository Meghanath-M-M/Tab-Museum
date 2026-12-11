<img width="1280" height="640" alt="git (1)" src="https://github.com/user-attachments/assets/8920b256-2ba8-4988-b824-5351134eb4bd" />



# Tab Museum 🎯


## Basic Details
### Team Name: padakalam


### Team Members
- Team Lead: Meghanath MM - Government Engineering College Kozhikode
- Member 2: Ajay Pookodan - Government Engineering College Kozhikode

### Project Description
It is museum of all tabs opened in chrome, Museum of Tabs turns your embarrassing browser history — abandoned tabs, half-read articles, forgotten clipboard text — into a pretentious art gallery exhibit, complete with gold frames and snobbish curator captions rating each one's "artistic value" and "significance." 

### The Problem (that doesn't exist)
You have 47 tabs open, a clipboard full of forgotten copy-pastes, and a "read later" article from 2024. None of it is actually a problem — but doesn't it feel like it deserves a reckoning anyway?
Museum of Tabs treats your digital clutter as a body of work: gold frames, velvet ropes, and a pretentious curator who calls your abandoned recipe tab "a haunting meditation on intent versus execution."

### The Solution (that nobody asked for)
Museum of Tabs — an AI curator that turns your open tabs and clipboard history into gallery exhibits, complete with gold frames and pretentious artistic critiques nobody requested.

## Technical Details
### Technologies/Components Used
For Software:
- JavaScript,CSS,HTML
- no frameworks
- no libraries
- Antigravity,claude

For Hardware:
- none

### Implementation
For Software: Chrome extension
# Installation
`https://github.com/Meghanath-M-M/Tab-Museum.git`
To install this extension locally in your Chrome browser:

1. Clone or unzip this repository onto your computer.
2. Open Google Chrome and type `chrome://extensions/` into the URL bar.
3. In the top right corner, toggle on **Developer mode**.
4. Click **Load unpacked** in the top left.
5. Select the repository folder (the one containing this `README.md` file).

# Setup & Usage Guide
1. **Default Offline Curator (No API Key Needed)**
   - The museum works immediately without any API key using domain-aware curator critiques (with local caching so exhibit scores stay consistent).
2. **Optional Gemini AI Curator**
   - Get a free key from [Google AI Studio](https://aistudio.google.com/app/apikey).
   - Open the extension's **Settings** page (via `chrome://extensions/` -> Details -> **Extension options**, or the **Settings** button inside the museum) and save your key locally (`chrome.storage.local`, sent only via the `x-goog-api-key` header).
   - When entering the museum, check the opt-in box on the entrance screen to allow sending sanitized tab titles and URL paths (with query parameters stripped) to Gemini.
3. **Explore & Interact**
   - Press `Alt+Shift+M` or click the extension icon to open or focus the museum.
   - Scroll horizontally with your mouse wheel, trackpad, or Left/Right arrow keys.
   - Left-click any framed tab to jump back to the original Chrome tab; right-click for options (Visit Website, Copy URL, Save Framed Print, View Details).
   - Copy text on websites to build a rolling **Copy-Pasted Regrets** history (secrets and password fields are automatically skipped).
   - Close a tab and refresh or reopen the museum to see it marked **SOLD** in Room 4 — click it to reopen the saved URL.


### Project Documentation
For Software:
Museum of Tabs — Short Documentation
What it is: A Chrome extension that turns your open tabs and clipboard history into an art gallery, with an AI curator writing pretentious critiques of each one.
The Problem (that doesn't exist): Your 47 open tabs and forgotten clipboard text aren't a real problem — but they feel like they deserve a reckoning.
The Solution (nobody asked for): Every tab becomes a framed "exhibit" with a fake title, medium, dramatic AI-written critique, and arbitrary "Artistic Value" score.
Tech Stack:
Vanilla HTML/CSS/JS — no frameworks
Chrome Extension APIs (`chrome.tabs`, `chrome.windows`, `chrome.storage.local`, content script clipboard listener)
Gemini API (optional opt-in via `fetch()` with `x-goog-api-key` header)
Google Fonts (Playfair Display, Roboto)
Why it's useless (on purpose): Museum-level effort applied to something with zero real stakes — that mismatch is the whole joke.

# Screenshots (Add at least 3)
<img width="1917" height="1015" alt="Screenshot 2026-09-12 050258" src="https://github.com/user-attachments/assets/2da43bbf-3915-434a-bbf2-164bddc60ad3" />
Home Page of the Tab Museum

<img width="1917" height="1018" alt="Screenshot 2026-09-12 050318" src="https://github.com/user-attachments/assets/505f7a95-9157-4d52-9f51-c97f7467fdee" />
welcome tab of tab museum

<img width="1915" height="1020" alt="Screenshot 2026-09-12 050411" src="https://github.com/user-attachments/assets/c795a426-b64d-4e5d-ac23-9790c5671c42" />
<img width="1916" height="1015" alt="Screenshot 2026-09-12 050441" src="https://github.com/user-attachments/assets/33473c89-692d-47a9-bdf0-c0efc1105537" />
Tabs opened in Chrome.

## Team Contributions
- Meghanath MM - architecture, interactive gallery, tab lifecycle, and integration
- Ajay Pookodan - Git workflow, research, and documentation
    
---
Made with ❤️ at TinkerHub Useless Projects 

![Static Badge](https://img.shields.io/badge/TinkerHub-24?color=%23000000&link=https%3A%2F%2Fwww.tinkerhub.org%2F)
![Static Badge](https://img.shields.io/badge/UselessProjects--26-26?link=https%3A%2F%2Ftinkerhub.org%2Fevents%2F1M8ORET9A1%2Fuseless-projects-3.0)



