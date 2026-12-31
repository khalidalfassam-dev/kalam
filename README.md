# Kalam

Kuwaiti Arabic speakers who mix in English have trouble turning speech into text, because most tools translate, misspell or upload their words. Kalam shows their words live, in both languages, and keeps everything on their own laptop.

**Who it is for:** Kuwaiti speakers who mix Arabic and English and do not want their voice uploaded.

## Features
1. The user can speak and see their words appear live on their Windows laptop. When they stop, a slower and more exact pass replaces the draft. They can switch between one full text and lines with times. A sentence that starts in Arabic, or is mostly Arabic, runs right to left; other sentences run left to right. They can also use an existing recording.
2. The user can save their own word list, which puts English words back into English letters in their transcripts, and check a spelling in an online dictionary. This also works on a phone. The list is optional.

## Where things run
| Part | Where |
|---|---|
| Recording and transcript | The user's laptop only |
| Transcription helper | The user's laptop, `127.0.0.1` only |
| Email, login and word list | Supabase, with row level security |
| Dictionary check | [dictionaryapi.dev](https://dictionaryapi.dev), which receives only the one English word the user typed |

## Bootcamp topics
| Topic | Where |
|---|---|
| Database | `supabase/migrations` |
| Login and data rules | `app/login`, `lib/supabase.ts`, and the policies in the migration |
| Secret keys | There is no secret key. The Supabase publishable key is read on the server from `.env.local` |
| API (choose one) | `lookUp` in `app/words/actions.ts` asks a live dictionary |
| Also used: AI | `helper/`: the Whisper speech model runs on the laptop, not in the cloud |

## Run Kalam on your own Windows laptop (for instructors)
These steps let you transcribe on your own laptop, with your own helper and your own connection code. You do not need the author's laptop. Run every command in **PowerShell**.

**Please read first**
- **Not tested on a fresh laptop.** Kalam has run on one laptop only: a Surface Pro 8 with Windows 11, 32 GB of memory and Intel Iris Xe graphics. [What is tested](#what-is-tested-and-what-is-not) lists the details.
- You need Windows 11 (64-bit, Intel or AMD), internet for the setup, and several GB of free space. The speech model alone is 1.08 GB.
- You do **not** need `npm install`, a `.env.local` file or any Supabase details, because these steps use the live site.

### Graphics
Live words need a graphics chip that supports **Vulkan**, with a current driver and about 2 GB of memory it can use. Slower laptops may show live words late. A laptop without Vulkan is not supported by these steps.

### 1. Install the tools
| Tool | Version | Download page | Version on the author's laptop |
|---|---|---|---|
| Git | 2.56.1.2 | [gitforwindows.org](https://gitforwindows.org/) | 2.56.1 |
| Node.js LTS | 26.15.1 | [nodejs.org](https://nodejs.org/) | 26.14.0 |
| CMake | 4.5.2 | [cmake.org](https://cmake.org/download/) | 4.4.4 |
| Vulkan SDK | 1.4.370.0 | [vulkan.lunarg.com](https://vulkan.lunarg.com/sdk/home) | 1.4.370.0 |
| Visual Studio Build Tools 2026, with C++ | 18.13.2 | [visualstudio.microsoft.com](https://visualstudio.microsoft.com/downloads/) | 18.13.2 |

```powershell
winget install -e --id Git.Git --version 2.56.1.2
winget install -e --id OpenJS.NodeJS.LTS --version 26.15.1
winget install -e --id Kitware.CMake --version 4.5.2
winget install -e --id KhronosGroup.VulkanSDK --version 1.4.370.0
winget install -e --id Microsoft.VisualStudio.BuildTools --version 18.13.2 --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```
**Close PowerShell and open a new window**, so that it finds the new tools.

### 2. Get Kalam and the speech engine
Kalam uses [whisper.cpp](https://github.com/ggml-org/whisper.cpp) version **b5907**.
```powershell
git clone https://github.com/khalidalfassam-dev/kalam C:\kalam
git clone --branch b5907 --depth 1 https://github.com/ggml-org/whisper.cpp C:\whisper
```

### 3. Build the speech engine
This took about 11 minutes on the author's laptop. Use this build: the ready-made Windows downloads of b5907 have no Vulkan version.
```powershell
cmake -S C:\whisper -B C:\whisper\build -DGGML_VULKAN=ON
cmake --build C:\whisper\build --config Release -j
```

### 4. Make the Arabic (UTF-8) copy of the engine
**Do not skip this.** On Windows, the normal `whisper-cli.exe` damages the Arabic text that Kalam gives it, and the final transcript gets worse. This makes a copy that reads Arabic correctly.
```powershell
$bin = 'C:\whisper\build\bin\Release'
$mt = (Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin' -Recurse -Filter mt.exe | Where-Object FullName -like '*\x64\*' | Select-Object -Last 1).FullName
'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1"><application><windowsSettings><activeCodePage xmlns="http://schemas.microsoft.com/SMI/2019/WindowsSettings">UTF-8</activeCodePage></windowsSettings></application></assembly>' | Set-Content "$bin\utf8.manifest" -Encoding ascii
Copy-Item "$bin\whisper-cli.exe" "$bin\whisper-cli-utf8.exe"
& $mt -nologo -manifest "$bin\utf8.manifest" "-outputresource:$bin\whisper-cli-utf8.exe;#1"
```
Check it. This must print `True`:
```powershell
(Get-Content "$bin\whisper-cli-utf8.exe" -Raw) -match 'activeCodePage'
```

### 5. Download the two models
| Model | Size | Link |
|---|---|---|
| Whisper large-v3, q5_0 | 1.08 GB | [ggml-large-v3-q5_0.bin](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-large-v3-q5_0.bin) |
| Silero speech detection 6.2.0 | 0.9 MB | [ggml-silero-v6.2.0.bin](https://huggingface.co/ggml-org/whisper-vad/blob/main/ggml-silero-v6.2.0.bin) |

```powershell
curl.exe -L -o C:\whisper\models\ggml-large-v3-q5_0.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-q5_0.bin
curl.exe -L -o C:\whisper\models\ggml-silero-v6.2.0.bin https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin
```
Check them. This must print `True` twice:
```powershell
(Get-FileHash C:\whisper\models\ggml-large-v3-q5_0.bin).Hash -eq 'd75795ecff3f83b5faa89d1900604ad8c780abd5739fae406de19f23ecd98ad1'
(Get-FileHash C:\whisper\models\ggml-silero-v6.2.0.bin).Hash -eq '2aa269b785eeb53a82983a20501ddf7c1d9c48e33ab63a41391ac6c9f7fb6987'
```

### 6. Create the helper's settings
This file stays on your laptop. Git ignores it.
```powershell
@'
{
  "port": 8787,
  "origins": ["https://kalam-five-tau.vercel.app"],
  "whisperExe": "C:/whisper/build/bin/Release/whisper-cli-utf8.exe",
  "serverExe": "C:/whisper/build/bin/Release/whisper-server.exe",
  "vadExe": "C:/whisper/build/bin/Release/whisper-vad-speech-segments.exe",
  "model": "C:/whisper/models/ggml-large-v3-q5_0.bin",
  "vadModel": "C:/whisper/models/ggml-silero-v6.2.0.bin"
}
'@ | Set-Content C:\kalam\helper\config.local.json -Encoding ascii
```

### 7. Start the helper and get your code
```powershell
node C:\kalam\helper\server.mjs
```
Wait for **Helper is ready**, and keep the window open. The helper prints a private link. Your connection code is the part after `#code=`. It changes every time the helper starts, and it works only on this laptop. Press `Ctrl+C` to stop the helper.

### 8. Connect and speak
1. In Microsoft Edge, open [the live site](https://kalam-five-tau.vercel.app/login) and create an account with made-up details. If the site asks you to confirm your email, do that first.
2. In the same browser, open the private link that **your** helper printed.
3. Choose **Allow** when Edge asks about the local network and the microphone.
4. When you see **Connected to this laptop**, press **Start speaking**. Press **Stop** for the final transcript.

### If something goes wrong
| You see | Do this |
|---|---|
| `The file for "…" was not found` | Check the paths in step 6 and that steps 3 to 5 finished |
| `The live engine did not start` | Update the graphics driver, then start the helper again |
| `The helper is not reachable` | Start the helper. If you chose **Block**, click the icon beside the web address, allow the local network, and refresh |
| `Wrong connection code` | Open the newest link from your helper |
| `EADDRINUSE` | A helper is already running. Close the other window first |

### Mac: not tested
- No one has run Kalam's helper on a Mac, and these steps are for Windows only.
- The helper is plain Node.js and whisper.cpp supports Apple graphics, so it may work. It would need Xcode command line tools, CMake, Node.js and Mac paths in the settings file. Step 4 should not be needed.
- Use Chrome or Edge. Safari is expected to block the link between the live site and a local helper.
- Older Intel Macs will probably be too slow.

### What is tested and what is not
| Part | Status |
|---|---|
| Live and final transcription on the author's laptop | Tested |
| Steps 3, 4, 6 and 7 | Tested on 31 December 2026 on the author's laptop, in a separate folder with other folder names. A computer-voice recording was transcribed |
| Steps 2 and 5 | The addresses and the engine version were checked. The full downloads were not repeated |
| Step 8 with a new account | **Not tested** with this separate setup |
| Both models | The published checksums match the files used by the author |
| Step 1, and the whole setup on a fresh laptop | **Not tested** |
| Other graphics chips (NVIDIA, AMD, Windows on Arm) | **Not tested** |
| Mac | **Not tested** |
| A simple installer | **Missing.** The setup is manual |
| Transcription without the helper, or on a phone | **Missing.** It is not possible in this version |

## Run the website itself (for developers)
Only needed to change the site. You also need your own Supabase project, with the SQL file in `supabase/migrations`.
1. Run `npm install`, copy `.env.example` to `.env.local` and fill it in.
2. Add `http://localhost:3000` to `origins` in `helper/config.local.json`.
3. Run `npm run build`, then `npm start`. Start the helper in a second window with `npm run helper`.
4. Run `npm test` for the tests.

The helper answers only the sites listed in `origins`, and only with the code from its link.

## Security
- The helper listens only on `127.0.0.1`, checks the site and the code, and deletes its temporary files.
- Most serious finding: the speech engine accepted requests from any website open in the browser. Fixed with a random port and a secret address.
- Known limits: Supabase does not check for leaked passwords in this project, and email confirmation may be off for the demo.

## Not in this version
Transcribing on a phone (it needs the laptop helper), reading whole Mental Note files, pictures, saving transcripts, and a second check for invented phrases. Automatic transcripts can contain mistakes, so check anything important against the recording.
