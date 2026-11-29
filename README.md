# Inside Syonan

You have a ten-dollar note. Can you buy another bowl of rice?

*Inside Syonan* is a first-person, voice-playable reconstruction of civilian life in Singapore during the Japanese Occupation, 1942–1945. Wake in a kampong bedroom, walk to school and come home to find someone chopping tapioca for supper. Slide from 1942 to 1945 without moving from the table. More paper notes appear as the rice jar empties.

Ask the AI guide why the household is mixing tapioca into the rice. Its answer draws on Ismail bin Zain’s recollection of how his family stretched its ration. You can interrupt mid-answer, ask to see the bowl more closely, or say “Take me home” and watch the scene move with you. The household and its neighbours are fictional. Oral histories and surviving school materials ground the questions visitors can ask.

[Open the exhibit](https://inside-syonan.jeraldine-t.chatgpt.site/) · [Open the one-minute guided demo](https://inside-syonan.jeraldine-t.chatgpt.site/demo)

## Try it

- Allow microphone access and say “Take me to the kitchen.” Ask to pick up the ration card, open the front door or walk to school. The route and the conversation share the same selected year.
- Say “Zoom in” to look more closely. Use the on-screen route and object controls or navigate them with Tab and Enter. Inside the scene, use WASD to walk and the arrow keys to look around.
- At school, say “Take me home” to watch supper being prepared. The Route menu also lets you return to the bedroom.
- The one-minute demo navigates automatically with freshly generated GPT-Live narration and the visitor microphone off. In the main exhibit, you lead the conversation. Choose Walk in 3D to move between the house, school, gardens and shops. Drag to turn, use WASD or the touch steps, and tap to handle the ration card or inspect the supper table. Drag or zoom to inspect, use voice commands to focus on period objects, or follow markers and Go to… to visit another scene. Tap selected residents to speak with fictional characters. The images are modern historical illustrations, not archival photographs.

## Run locally

With Python 3 and Node.js 20 or later installed, run:

```sh
npm run build
npm run dev
```

Open http://localhost:5173 or http://localhost:5173/demo. The photographic exhibit, touch and keyboard controls work without an API key. Voice requires server-side OpenAI credentials and access to the Live model configured for the project. See the configuration checks in [worker/index.js](worker/index.js).

## How it works

The exhibit uses an interactive network of photographic scenes, not linear video. Walk in 3D loads the same-origin Blender set and articulated Three.js cast on demand. A same-origin Worker exchanges WebRTC session offers with OpenAI. A small set of client actions connects the conversation to movement, object inspection, the timeline context and the household’s supper.

The build notes identify the sources for each scene, date the pre-fall Katong memory separately, and explain which places, people, gestures and year-to-year changes were reconstructed. [Read the historical and production notes](model/BUILD-NOTES.md).
