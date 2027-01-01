import {matchesCategory} from './project-catalogue.mjs';

// Project facts come from the linked submissions and the author's local source files.
// Artwork is an original binding design, not a screenshot of the application.
export const categories = [
  {id:'all', label:'All projects'}, {id:'ml', label:'Machine learning'},
  {id:'ai', label:'Applied AI'}, {id:'mobile', label:'Web & mobile'},
  {id:'design', label:'Product design'}, {id:'awarded',label:'Awarded projects'}
];
const selection = [
  {
    id:'guardian-angel', title:'GuardianAngel', coverTitle:['Guardian','Angel'],
    subtitle:'An eye in the sky.', event:'McGill AeroHacks · AeroPitch', eventType:'hackathon', year:'2026',
    award:'Best Use of ElevenLabs', honor:{kind:'winner',label:'Best Use of ElevenLabs'},
    demo:{width:1280,height:720,seconds:7,description:'A drone follows a snowy walkway beside the voice guidance screen.'},
    categories:['ml','ai','mobile'],
    color:'#264c45', gold:'#e1cc8b', motif:'wings',
    diagram:['drone','frame','voice'],
    summary:'A drone prototype describes obstacles aloud for people with low vision.',
    story:'GuardianAngel brings computer vision and voice together. A drone supplies the view; a vision pipeline identifies obstacles and landmarks; spoken descriptions help the listener understand the surroundings.',
    features:['Camera frames become descriptions of obstacles and landmarks.','Speech synthesis turns the visual information into audible guidance.','Navigation events are recorded for reviewing the prototype.'],
    note:'A hackathon prototype exploring assistive navigation.',
    stack:['Python','OpenCV','Gemini','ElevenLabs','Flutter','MongoDB'],
    links:[{label:'View submission',url:'https://devpost.com/software/guardianangel-bya6mk'}],
    source:'https://devpost.com/software/guardianangel-bya6mk'
  },
  {
    id:'crest', title:'Crest', coverTitle:['Crest'], subtitle:'Make spending make sense.',
    event:'MPC Hacks', eventType:'hackathon', year:'2026', award:'3rd · Brim Financial Challenge', categories:['ai','design'],
    honor:{kind:'podium',label:'3rd · Brim Financial Challenge'},
    demo:{width:1280,height:780,seconds:7,description:'A spending dashboard opens into a 3D view of transactions and a list of policy flags.',context:'Demo transactions'},
    color:'#263f5b', gold:'#e5c889', motif:'crest',
    diagram:['receipt','chart','flag'],
    summary:'Teams can see where their money goes and spot unusual expenses.',
    story:'Crest puts financial information into a shared view. Business leaders explore spending by department, while employees use a dedicated portal and an AI assistant to understand expense reports.',
    features:['Interactive spending dashboards with a 3D data display.','AI-assisted expense summaries and decision suggestions.','Unusual transaction detection and report generation.'],
    note:'Built as a team at MPC Hacks.', stack:['Python','JavaScript','TypeScript'],
    links:[{label:'View submission',url:'https://devpost.com/software/crest-kglqay'},{label:'Source code',url:'https://github.com/Atlearia/mpchacks'}],
    source:'https://devpost.com/software/crest-kglqay'
  },
  {
    id:'gta-vi', title:'GTA VI', coverTitle:['GTA VI'], subtitle:'A clearer view of the road.',
    event:'ApplETS Mobile Challenge', eventType:'hackathon', year:'2026', award:'2nd overall', categories:['ml','mobile'],
    aliases:['Ground Threat Assessment','Visual Identifier','Tread'],
    honor:{kind:'podium',label:'2nd overall'},
    demo:{width:1280,height:800,seconds:9,description:'A Montréal map leads to a traffic camera, highlighted vehicles and a collision history.',context:'Recorded camera data'},
    color:'#844929', gold:'#f0d19a', motif:'road',
    diagram:['camera','road','pin'],
    summary:'Explore Montréal’s traffic cameras and past collisions to spot potential hazards along a route.',
    story:'GTA VI brings road observations into a mobile map. Public Québec 511 camera clips provide a visual source, while detection results and nearby city reports help a user inspect what is happening along a route.',
    features:['Driving and pedestrian map views with live location.','Object detection on public camera clips.','Location-based warnings and a simulated Griffintown route.'],
    note:'Prototype detections and priority scores are fallible; they are not accident probabilities.',
    stack:['Flutter','Computer vision','DEIMv2','OpenStreetMap'], links:[],
    source:'Local author README: ApplETS/GTA VI/README.md'
  },
  {
    id:'bartr', title:'Bartr', coverTitle:['Bartr'], subtitle:'Give things a second story.',
    event:'ApplETS Mobile Challenge', eventType:'hackathon', year:'2025', award:'1st overall · Best UI/UX', categories:['mobile','design'],
    honor:{kind:'winner',label:'1st overall · Best UI/UX'},
    demo:{width:720,height:1426,seconds:6,description:'A swipe moves from a vintage camera to a bicycle, then to fresh strawberries.',context:'Sample listings'},
    color:'#71503e', gold:'#edcda0', motif:'exchange',
    diagram:['box','chat','swap'],
    summary:'Swipe through nearby offers, match with a neighbour and arrange a trade.',
    story:'Bartr explores trading when local communities need to rely on one another. A familiar swipe interaction makes browsing offers approachable, then matches lead into a conversation and an exchange.',
    features:['Swipe through items available for trade.','Match compatible offers and start a conversation.','A product designed around local exchange.'],
    note:'Team project at the seventh ApplETS Mobile Challenge.',
    stack:['Flutter','Firebase','Cloud Firestore'],
    links:[{label:'LinkedIn',url:'https://ca.linkedin.com/in/ningye7'}],
    source:'https://ca.linkedin.com/in/ningye7'
  },
  {
    id:'livejam', title:'LiveJam', coverTitle:['LiveJam'], subtitle:'Find the music around you.',
    event:'McGill CodeJam 14', eventType:'hackathon', year:'2024', award:'Live music discovery', categories:['ai','mobile','design'],
    demo:{width:720,height:1426,seconds:7,description:'An event listing opens to a concert page and a ticket selector.',context:'Sample events'},
    color:'#59344d', gold:'#e5c4a3', motif:'music',
    diagram:['music','pin','ticket'],
    summary:'Find live music at local restaurants and book tickets from your phone.',
    story:'LiveJam began with a frustrating search for a restaurant playing live music. The team built a mobile experience for finding events and an administration interface for venues to manage their listings.',
    features:['Scraping and AI help gather event information.','Mobile event discovery and ticket purchasing.','A venue interface for managing upcoming performances.'],
    note:'Team project submitted to McGill CodeJam 14.',
    stack:['Flutter','NestJS','Next.js','PocketBase','OpenAI'],
    links:[{label:'View submission',url:'https://devpost.com/software/livejam'}],
    source:'https://devpost.com/software/livejam'
  },
  {
    id:'atelier', title:'JuRédige', coverTitle:['JuRédige'], aliases:['Atelier des actes','Juredige'], subtitle:'Draft with the evidence in view.',
    event:'CAIJ · Défi 2', eventType:'hackathon', year:'2026', award:'Notarial drafting prototype', categories:['ml','ai'],
    demo:{width:1280,height:780,seconds:6,description:'A French property deed opens beside a review of its missing information.',context:'Fictional case'},
    color:'#493d61', gold:'#ddc69c', motif:'quill',
    diagram:['paper','search','pen'],
    summary:'Notaries can check sources and spot missing facts as they draft clauses in French.',
    story:'JuRédige approaches drafting as a reviewable process. It brings dossier facts, retrieved passages, proposed clauses, objections, and recorded decisions into one workspace.',
    features:['Hybrid retrieval combines embeddings, lexical search, and reranking.','Missing facts and contradictory instructions remain visible.','A clause editor keeps alternatives and supporting passages close.'],
    note:'Produces drafts for professional review; it does not sign or execute an act.',
    stack:['Python','RAG','Qdrant','BM25','Reranking'], links:[],
    source:'Local author files: CAIJ/README.md and CAIJ/notary-app/public/index.html (JuRédige branding)'
  },
  {
    id:'walkway', title:'Walkway', coverTitle:['Walkway'], subtitle:'A campus with a way through.',
    event:'McGill CodeJam 16', eventType:'hackathon', year:'2026', award:'Best Pitch', categories:['mobile','design'],
    honor:{kind:'winner',label:'Best Pitch'}, aliases:['McGill campus accessibility','CodeJam16'],
    demo:{width:1280,height:780,seconds:9,description:'A campus route continues indoors on a 3D floor plan, then back outside.'},
    color:'#3e5b47', gold:'#e7d39a', motif:'compass',
    diagram:['pin','route','chair'],
    summary:'Find a step-free route between rooms at McGill, from the campus paths to the elevators inside.',
    story:'Walkway helps people plan a journey across campus. Its routing distinguishes walking from manual-wheelchair travel and accounts for stairs, while campus and indoor views give the journey more context.',
    features:['Campus place search and route previews.','Wheelchair and walking profiles with stair-aware routing.','Indoor views and spoken route guidance.'],
    note:'An accessibility planning prototype; on-site conditions can change.',
    stack:['JavaScript','WebGL','Graph routing'],
    links:[{label:'Open Walkway',url:'https://walkway-mcgill.vercel.app/'}],
    source:'Local author files: walkway/README.md, routing.mjs, indoor-trip.mjs, voice-guidance.mjs'
  },
  {
    id:'hope-harvest', title:'Hope Harvest', coverTitle:['Hope','Harvest'], aliases:['HopeHarvest','WTM Montréal'],
    subtitle:'What’s on the shelf?',
    event:'Women Techmakers Buildathon', eventType:'buildathon', year:'2026', award:'3rd overall', categories:['ml','ai'],
    honor:{kind:'podium',label:'3rd overall'},
    demo:{width:1280,height:720,seconds:7,description:'Selecting a grocery price highlights the matching product and tag in a shelf photo.',context:'Annotated sample'},
    color:'#674030', gold:'#f1cd8c', motif:'harvest',
    diagram:['camera','box','receipt'],
    summary:'Match groceries in a shelf photo to their price tags, including deals that need a membership.',
    story:'Hope Harvest finds products in a shelf photo and reads their labels. A reviewer can check each proposed match against the original image.',
    features:['Locate products and price tags in one photo.','Read prices, units and offer conditions.','Flag uncertain matches for review.'],
    note:'The demo uses the annotated dairy shelf example. Price matches need review.',
    stack:['Python','FastAPI','Grounding DINO','Qwen3-VL'],
    links:[{label:'Scanner source',url:'https://github.com/Atlearia/Hope-Harvest-'}],
    source:'https://github.com/Atlearia/Hope-Harvest-/tree/main/server'
  },
  {
    id:'ageii', title:'AGEII', coverTitle:['AGEII'], subtitle:'See the obstacle. Hear the context.',
    aliases:['Waypoint','AGEEI'],
    event:'Pedestrian assistance', year:'', award:'Vision and spoken warnings', categories:['ml','ai'],
    demo:{width:390,height:844,seconds:7,description:'As a pedestrian approaches a barrier, the camera marks obstacles and their distance.'},
    color:'#364d60', gold:'#dfcea0', motif:'eye',
    diagram:['eye','flag','voice'],
    summary:'A camera prototype tells pedestrians where it spots potential hazards.',
    story:'AGEII pairs an RF-DETR detector with a Gemma vision-language model. The detector locates objects; the contextual model reviews recent frames and detections to explain possible hazards under a walking assumption.',
    features:['Object boxes, labels, and tracking IDs from sampled video.','Contextual hazard descriptions tied to valid detections.','Image-relative directions and prioritized spoken warnings.'],
    note:'A prototype, not a validated independent navigation aid. Alert priorities are heuristic.',
    stack:['Python','RF-DETR','Gemma','Computer vision'], links:[],
    source:'Local author README: Scriptorium/AGEII/README.md'
  },
  {
    id:'motionbound', title:'MotionBound', coverTitle:['Motion','Bound'], subtitle:'Your movement becomes the controller.',
    event:'Interactive combat prototype', year:'', award:'Camera-controlled 3D arena', categories:['ml','design'],
    demo:{width:1280,height:720,seconds:7,description:'A player closes the distance, attacks and dodges in a 3D arena.',context:'Keyboard controls'},
    color:'#733e38', gold:'#e6c592', motif:'sword',
    diagram:['camera','hand','sword'],
    summary:'Swing a sword or draw a bow in a 3D arena using hand movements tracked by a camera.',
    story:'MotionBound links a Python camera pipeline to a Three.js arena over a local WebSocket. Tracked hands place the weapons, sword traces detect hits, and an archery gesture draws and releases a ballistic arrow.',
    features:['Camera-driven sword and bow placement.','Swept blade collisions and ballistic arrow hits.','Keyboard, simulated, and external input modes.'],
    note:'Camera depth and occlusion remain approximations; some actions still use keyboard input.',
    stack:['TypeScript','Three.js','Python','MediaPipe','WebSocket'], links:[],
    source:'Local author README: MotionBound/3d/README.md'
  },
  {
    id:'youmii', title:'Youmii', coverTitle:['Youmii'], subtitle:'A little company on your desktop.',
    event:'Windows desktop companion', year:'', award:'Chat, memory, and play', categories:['ai','design'],
    demo:{width:1024,height:800,seconds:5,description:'Opening the radial menu reveals a chat box where a greeting is typed.'},
    color:'#68455f', gold:'#e7cfa9', motif:'companion',
    diagram:['desktop','chat','chip'],
    summary:'A Windows desktop companion that remembers your chats and runs a language model locally.',
    story:'Youmii brings conversation into a floating desktop companion. Its layered C# application stores messages and simple extracted facts in SQLite and can connect to Ollama for local model responses.',
    features:['Radial controls for chat, settings, and games.','Persistent conversation history and simple fact memory.','Local Ollama integration with an offline response fallback.'],
    note:'Also developed under the name Youm. Offline fallback replies are scripted.',
    stack:['C#','WPF','.NET','SQLite','Ollama'], links:[],
    source:'Local author source: Scriptorium/Youm/Youmii.Core/Services/ConversationService.cs and Youmii.Infrastructure/Brain/SmartBrainClient.cs'
  },
  {
    id:'optiframe', title:'OptiFrame', coverTitle:['OptiFrame'], subtitle:'From photograph to lens contour.',
    event:'Lens measurement research', year:'', award:'Calibrated computer vision', categories:['ml','ai'],
    demo:{width:880,height:828,seconds:4,description:'A calibrated sample image becomes a measured lens outline.',context:'Test image'},
    color:'#345d5d', gold:'#ded3a6', motif:'lenses',
    diagram:['camera','glasses','ruler'],
    summary:'Estimate the shape and size of eyeglass lenses from a calibrated photo.',
    story:'OptiFrame uses a known ArUco board to rectify a capture before lens segmentation. It checks capture quality, extracts a contour, and computes dimensions, perimeter, and area in physical units.',
    features:['Board-based calibration and capture-quality checks.','L+GNet segmentation with contour extraction.','JSON and physically sized SVG exports, plus prototype frame geometry.'],
    note:'Physical lens accuracy remains unvalidated; synthetic checks are not real-lens measurements.',
    stack:['Python','PyTorch','OpenCV','L+GNet','FastAPI'], links:[],
    source:'Local author README: CodeML/SNSF - OptiFrame/README.md'
  },
  {
    id:'equialgo', title:'ÉquiAlgo', coverTitle:['ÉquiAlgo'], subtitle:'Make allocation assumptions visible.',
    event:'CodeML · IVADO Challenge', eventType:'hackathon', year:'2026', award:'Top 4 finalist', categories:['ml','ai'],
    honor:{kind:'finalist',label:'Top 4 finalist'}, aliases:['IVADO fairness challenge','Ivago'],
    demo:{width:1280,height:720,seconds:6,description:'Three policies are compared across 10,000 simulated applications. The regional approval gap falls from 21.1 to 8.7 percentage points.',context:'Simulation results'},
    color:'#57513a', gold:'#e7d59e', motif:'balance',
    diagram:['chart','balance','report'],
    summary:'Compare grant decisions across regions and see how a change in policy affects who gets funded.',
    story:'ÉquiAlgo separates prediction from allocation policy. It compares tabular models, audits bias, and tests alternative assumptions before exporting an allocation and a report explaining the tradeoffs.',
    features:['Nested validation for model selection and comparison.','Bias-mitigation comparisons and sensitivity scenarios.','Budget-constrained allocation with reproducible reports.'],
    note:'Also archived as Ivago. Results on historical labels do not establish fairness against an independent reference.',
    stack:['Python','CatBoost','Fairlearn','Jupyter'], links:[],
    source:'Local author README: CodeML/IVADO - EquiAlgo/README.md'
  },
  {
    id:'neon-cat', title:'The Neon Cat', coverTitle:['The Neon','Cat'], subtitle:'Change the physics. Find the way.',
    event:'McGill Physics Hackathon', eventType:'hackathon', year:'', award:'Physics maze puzzle', categories:['mobile','design'],
    demo:{width:1280,height:720,seconds:9,description:'A cat moves through glowing walls and obstacles as the physics settings change.'},
    color:'#4d3e6b', gold:'#dfc79e', motif:'cat',
    diagram:['cat','flame','maze'],
    summary:'Change heat, mass and pressure to guide a cat through a maze.',
    story:'The Neon Cat turns a maze into an experiment. Players apply different tools to influence the puzzle and reach a goal, with distinct levels, visual effects, and sound supporting the experience.',
    features:['Multiple maze layouts and goals.','Six physics-inspired tools with distinct interactions.','A custom game loop, renderer, and audio system.'],
    note:'The Phy and 2026PhysicsHackathon versions are represented by this single project.',
    stack:['JavaScript','Canvas','Game physics'], links:[],
    source:'Local author files: Coding/Phy/package.json, src/data/tools.js, src/data/levels.js'
  },
  {
    id:'ethereal-bow', title:'Ethereal Bow', coverTitle:['Ethereal','Bow'], subtitle:'Draw back a thread of light.',
    event:'Minecraft Fabric mod', year:'', award:'Custom fantasy weapon', categories:['design'],
    demo:{width:1280,height:720,seconds:6,description:'The bow charges in stages and releases a beam of light.',context:'Item preview'},
    color:'#2f5051', gold:'#e4d6af', motif:'bow',
    diagram:['bow','beam','target'],
    summary:'A Minecraft mod that turns a bow shot into a beam of light. Draw longer to hit harder.',
    story:'Ethereal Bow replaces the ordinary shot with a raycast beam. Drawing the bow changes its range and damage, while collision checks, enchantments, particles, and custom audio give the weapon its character.',
    features:['Charge-dependent beam range and damage.','Block and entity raycasts with enchantment effects.','Custom bow artwork, particles, and sound.'],
    note:'Built for Minecraft 1.20.1 using Fabric.',
    stack:['Java','Fabric','Minecraft'], links:[],
    source:'Local author source: IdeaProjects/etherealbow_Fabric_1.20.1/src/main/java/net/rsm/etherealbow/item/EtherealBowItem.java and src/main/resources/fabric.mod.json'
  },
  {
    id:'mathwebsite', title:'MathWebsite', coverTitle:['Math','Website'], subtitle:'Build confidence, one answer at a time.',
    event:'Math practice', year:'', award:'Interactive learning app', categories:['mobile','design'],
    demo:{width:1040,height:712,seconds:7,description:'Four correct answers build a streak as the next practice problem appears.'},
    color:'#7a5837', gold:'#efdaa5', motif:'numbers',
    diagram:['math','pen','chart'],
    summary:'Choose a difficulty, solve practice problems and track your streak.',
    story:'MathWebsite keeps the practice loop simple: choose a mode, solve a problem, and see progress toward a goal. The interface tracks answer streaks and problem timing, with a backend for recorded attempts.',
    features:['Generated problems with selectable difficulty.','Practice goals, streaks, and a progress display.','Attempt timing and optional progress recording.'],
    note:'Includes the MathExercice project lineage.',
    stack:['React','TypeScript','Vite','Node.js'], links:[],
    source:'Local author files: Coding/MathWebsite/package.json, src/features/practice/PracticeScreen.tsx and state/usePracticeState.ts'
  },
  {
    id:'overcomplicate-it', title:'Overcomplicate It', coverTitle:['Overcomplicate','It'], subtitle:'A very elaborate way to keep it simple.',
    event:'Creative coding playground', year:'', award:'Deterministic code transformer', categories:['mobile','design'],
    demo:{width:1250,height:804,seconds:5,description:'A short function expands into a much longer version in the adjacent editor.'},
    color:'#4a485d', gold:'#e0cba2', motif:'gears',
    diagram:['code','knot','code'],
    summary:'Turn a few lines of code into a tangled version and compare the two side by side.',
    story:'Overcomplicate It treats software abstraction as a joke you can interact with. A deterministic client-side transformer adds layers of ceremony while a two-panel interface lets readers compare the input and output.',
    features:['JavaScript, Python, Java, C++, and TypeScript choices.','Three overengineering modes and built-in examples.','Copyable results with no external API dependency.'],
    note:'A playful code-transformation experiment, not a production refactoring tool.',
    stack:['JavaScript','HTML','CSS','Node.js'], links:[],
    source:'Local author README: Documents/Playground/README.md'
  },
  {
    id:'alloprof-activity-studio', title:'Alloprof Activity Studio', coverTitle:['Alloprof','Activity Studio'],
    aliases:['Pizza Party Studio','Pizza lunch rush','Ally','Classroom Lens'],
    subtitle:'Learn the reasoning, one slice at a time.',
    event:'McKinsey AI Hackathon', eventType:'hackathon', year:'', award:'AI-assisted math learning', categories:['ai','mobile','design'],
    demo:{width:1280,height:780,seconds:10,description:'An unexpected guest count prompts a new pizza order before the slices are divided.'},
    color:'#67516e', gold:'#ebd3a1', motif:'numbers',
    diagram:['pizza','math','chat'],
    summary:'Students practise fractions by ordering pizza on a budget, with hints in English or French.',
    story:'Alloprof Activity Studio turns arithmetic into a school-fair pizza challenge. Learners compare portions, satisfy different tables, and work within a budget. Ally uses the current activity, scratchpad, and selected screen area to offer a small next step in English or French. A companion dashboard explores how teachers could review student reasoning and plan follow-up lessons.',
    features:['Interactive pizza orders with portion, budget, and delivery-fee constraints.','Bilingual AI coaching grounded in the learner’s work and activity context.','A teacher-dashboard prototype showing example misconceptions and next-step activities.'],
    note:'Built for the McKinsey AI Hackathon. The teacher dashboard uses sample student work.',
    stack:['JavaScript','HTML','CSS','Node.js','OpenAI'], links:[],
    source:'Local author files: McKinsey/pizza-party-studio/dist/index.html, ally-system-prompt.txt, server/ally.mjs and McKinsey/classroom-lens/dist/app.js'
  }
];

// Keep recognized work together on the top shelf, preserving editorial order within each group.
export const projects = selection.map(({demo,...project}) => {
  if(!demo)return project;
  const path = './project-assets/demos/' + project.id;
  return {...project,video:{...demo,src:path+'.mp4',poster:path+'.webp'}};
}).sort((a,b) => Number(!!b.honor) - Number(!!a.honor));

export function filterProjects(category) {
  return projects.filter(p => matchesCategory(p,category));
}
// Dimensions are metres in the source installation. Bases include the shelf top.
export {shelfSlots} from './project-catalogue.mjs';

export { clamp01, smooth, settleHeight } from './project-motion.mjs';
