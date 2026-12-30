# WineWood

A local AI creation studio for images and music. Write a prompt in your own words, let an LLM refine it if you like, and a model on your computer makes the result, up to eight at a time.

Built with [Tauri 2](https://tauri.app), React and TypeScript.

> Start the [FastAPI backend](backend/README.md) before the UI. See the guide for Windows setup, gateway discovery, ComfyUI checkpoints and model testing.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. The desktop app also needs [Rust and the Tauri prerequisites](https://tauri.app/start/prerequisites/).

**On Windows, the easy way:** install Node.js and [Python 3.12](https://www.python.org/downloads/) (tick "Add python.exe to PATH"), then double-click `Run WineWood.bat`. It starts the API in a second window and opens the app in full screen (F11 turns that on and off). The first run downloads what it needs. ComfyUI and the LLM are set up separately, see the [backend guide](backend/README.md).

Or run it from a terminal:

```bash
npm install
```

In a browser, at http://localhost:1420:

```bash
npm run dev
```

As a desktop app:

```bash
npm run tauri dev
```

To make an installer for the system you are on:

```bash
npm run tauri build
```

## Setting it up

Open **Settings**. The **Setup** part shows what is running and what is missing, with a link or a step for each. Paste your FreeLLMAPI key there and press **Connect**: WineWood checks it, keeps it on your computer in `backend/.env`, and uses it right away. You do not have to edit any file. If something is missing when you press Generate, WineWood lists it first and keeps your prompt.

**Music without a big graphics card:** choose **Music**, open **Model** in Generation Settings and pick **Auto** under FreeLLMAPI. WineWood looks for a music model among the ones FreeLLMAPI offers. To always use one of them, type its name in **Models**. FreeLLMAPI lists text-to-speech for audio, which only reads text aloud, so WineWood says so if it finds no music model there.

**Voice, language and length:** say what you want in the prompt, such as "instrumental" or "in Hindi". The length in Generation Settings is used every time you generate, also with Generate again.

**Saving:** Save to gallery asks for the format: PNG, JPG or WebP for images, MP3, WAV or FLAC for music.

## Where things are

| Path | What it holds |
|---|---|
| `src/lib/engine.ts` | FastAPI client for refinement, generation and model discovery |
| `src/lib/setup.ts` | What is running, what is missing for the current choice, and the steps to fix it |
| `src/components/Setup.tsx` | The Setup cards in Settings and the list shown when something is missing |
| `src/pages/Viewer.tsx` | Looking at one saved image or song inside the Library |
| `backend/setup.py` | Finds FreeLLMAPI and ComfyUI, checks keys and saves them in `backend/.env` |
| `backend/formats.py` | Saves images and songs in the chosen format, and ends a song at the chosen length |
| `backend/recipes.py` | Every kind of ComfyUI model WineWood can run, and what each one needs |
| `backend/fresh.py`, `tools/api.mjs` | Notice when the API is older than its files, for example after `git pull`, and start the new one |
| `src/lib/sizes.ts`, `backend/sizes.py` | Ratio and quality, and the size each model draws at before the picture is brought to the chosen one |
| `src/lib/agents.ts` | The 15 image agents and 14 song agents |
| `src/lib/models.ts` | The models, their memory needs, and which jobs each one can do |
| `src/store.tsx` | App state, history and the generate flow |
| `src/components`, `src/pages` | The screens |
| `src/components/Progress.tsx` | The progress bar on the right, fed by `GET /api/jobs/{jobId}` |
| `src/components/Backdrop.tsx` | The moving background. It stays still when the system asks for less motion |
| `src/lib/ideas.ts` | The example prompts in the empty prompt box. Tab takes the one on show. Add more, one per line |
| `src/lib/blocks.ts` | Random parts of a prompt, written `{snowy\|misty\|sunny}`. Each generation gets its own mix |
| `src/components/RefineDialog.tsx` | The window behind the Refine button |
| `src/lib/song.ts` | Reads voice, instrumental and language from the words of the prompt |
| `src/styles.css` | Light and dark themes. All colors are at the top |
| `src-tauri` | The desktop shell, with the graphics card check |
| `docs` | Project definition and workflow charts |

## In progress

Agent execution, model downloads and indexed document retrieval remain future work. See the backend guide for supported inputs and workflows.
