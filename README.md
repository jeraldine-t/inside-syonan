# Inside Syonan

You have a ten-dollar note. Can you buy another bowl of rice?

*Inside Syonan* is a first-person, voice-playable reconstruction of civilian life in Singapore during the Japanese Occupation, 1942–1945. Wake in a kampong bedroom, walk to school and come home to find someone chopping tapioca for supper. Slide from 1942 to 1945 without moving from the table. More paper notes appear as the rice jar empties.

Ask the AI guide why the household is mixing tapioca into the rice. Its answer draws on Ismail bin Zain’s recollection of how his family stretched its ration. You can interrupt mid-answer, ask to see the bowl more closely, or say “Take me home” and watch the scene move with you. The household and its neighbours are fictional. Oral histories and surviving school materials ground the questions visitors can ask.

[Play the private exhibit](https://inside-syonan.jeraldine-t.chatgpt.site/) · [Open the one-minute guided demo](https://inside-syonan.jeraldine-t.chatgpt.site/demo)

## Try it

- Allow microphone access and say “Take me to the kitchen.” Ask to pick up the ration card, open the front door or walk to school. The route and the conversation share the same selected year.
- Say “Zoom in” to look more closely. Use the on-screen route and object controls or navigate them with Tab and Enter. Inside the scene, use WASD to walk and the arrow keys to look around.
- At school, say “Take me home” to watch supper being prepared. The Route menu also lets you return to the bedroom.
- The one-minute demo navigates automatically with freshly generated GPT-Live narration and the visitor microphone off. In the main exhibit, you lead the conversation.

## Run locally

With Python 3 and Node.js 20 or later installed, run:

```sh
npm run build
npm run dev
```

Open http://localhost:5173 or http://localhost:5173/demo. The 3D exhibit, touch and keyboard controls work without an API key. For voice, configure `OPENAI_API_KEY` and `OPENAI_LIVE_MODEL` in the server environment. The project must have access to the selected Live model. See the configuration checks in [worker/index.js](worker/index.js).

## How it works

Three.js renders the Blender set and articulated characters. A same-origin Worker exchanges WebRTC session offers with OpenAI. A small set of client actions connects the conversation to movement, object inspection, the timeline context and the household’s supper.

The build notes identify the sources for each scene, date the pre-fall Katong memory separately, and explain which places, people, gestures and year-to-year changes were reconstructed. [Read the historical and production notes](model/BUILD-NOTES.md).

[Third-party notices](THIRD-PARTY-NOTICES.md)
