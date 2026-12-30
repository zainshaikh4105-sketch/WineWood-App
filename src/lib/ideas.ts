import type { Kind } from './types'

/** Example prompts for the empty prompt box, one per line. Add as many as you like. */
const IMAGE = `
A beautiful sunset over the mountains
A cozy cafe on a rainy street
Biryani on a brass plate, seen from above
A fox in a snowy forest at dawn
Logo for a small flower shop
A lighthouse in a storm, huge waves, dramatic light
An old bookshop with a sleeping cat in the window
A floating island with waterfalls and tiny houses
A red vintage car on a desert road at noon
Hot air balloons over a valley at sunrise
A glass of iced coffee on a wooden table, soft shadows
A dragon curled around a clock tower at night
A tiny robot watering a plant on a windowsill
A street market full of spices and lanterns
A quiet lake with a wooden pier in thick fog
Portrait of an elderly fisherman, weathered face, warm light
A city of glass under two moons
A wedding table with roses and candles, evening light
A samurai standing in a field of red flowers
An astronaut sitting on a swing in space
A bowl of ramen with steam rising, close up
A treehouse village connected by rope bridges
A koi pond from above, orange fish, green leaves
A lion made of autumn leaves
A minimalist poster of a mountain and a red sun
A grandmother cooking in a sunny kitchen
A pirate ship sailing through clouds
A neon alley in the rain, reflections on the ground
A white horse running along the beach at sunset
A chocolate cake with berries on a marble counter
A secret garden behind an old iron gate
A snow globe with a tiny village inside
A peacock with feathers spread, dark background
A train crossing a stone bridge in autumn
A jazz singer on a small smoky stage
A perfume bottle on wet black stone, studio light
A wizard's desk covered in maps and glowing bottles
A sleepy puppy in a basket of blankets
A temple on a cliff above the clouds
A modern living room with green plants and morning sun
A mermaid resting on rocks under the northern lights
A paper boat floating down a rainy street
A field of sunflowers under a stormy sky
A mango orchard in golden afternoon light
A futuristic motorbike in a white studio
Children flying kites on a rooftop at dusk
A giant whale swimming through a night sky
An old typewriter with flowers growing out of it
A rainy window with city lights blurred behind it
A knight and a small dragon sharing a campfire
Fresh bread on a floured table, rustic kitchen
A bride in a red dress in a palace courtyard
A cat in a tiny astronaut helmet
A frozen waterfall with blue ice caves
A comic book hero landing on a rooftop at night
A bamboo forest with rays of light
A cup of chai and a newspaper on a train window table
A crystal cave with an underground river
A carnival at night with a glowing ferris wheel
A portrait of a woman with flowers in her hair, oil painting
A tiny house on the back of a giant turtle
A black panther with golden eyes in the jungle
A desert oasis with palm trees and tents
A bicycle leaning on a blue wall, flowers in the basket
A mountain cabin in the snow with warm windows
An owl reading a book by candlelight
A fruit stall painted in watercolor
A phoenix rising from embers, dark sky
A ballet dancer in an empty old theatre
A rooftop garden above a busy city
A castle made of ice at sunrise
Sneakers floating in the air with splashes of paint
A shepherd with sheep on green hills, morning mist
An underwater city with domes and coral streets
A sandcastle with flags and a tiny gate
A red panda sleeping on a branch
A steampunk airship above an old harbour
A plate of colorful macarons on a pink background
A lonely tree on a hill under a sky full of stars
A detective in a long coat under a street lamp
A flower field shaped like a heart, seen from above
A library with ladders that go up to the clouds
A camel caravan at sunset, long shadows
An old wooden door covered in ivy
A child looking up at a huge friendly robot
A jungle temple with sunlight through the roof
A silver ring on dark velvet, macro photo
Bird's eye view of a turquoise beach with umbrellas
A girl with an umbrella walking through cherry blossoms
A bear fishing in a river at sunrise
A cyberpunk street food stall at night
A lavender field with a small stone house
A tiger drinking from a still pond, perfect reflection
Isometric tiny bedroom with a desk and fairy lights
A volcano at night with glowing rivers of lava
An elephant decorated for a festival
A cozy reading corner with a big armchair and rain outside
A fairy sleeping inside a tulip
A classic burger with melting cheese, dark background
A space station orbiting a ringed planet
A violin on a chair beside a window, dusty light
A winter market with wooden stalls and falling snow
A wolf howling on a cliff, big moon behind
Origami animals walking across a desk
A tea plantation on rolling hills, early morning
A hidden waterfall in a green canyon
A painter's studio full of canvases and light
A cute ghost holding a lantern in a pumpkin field
A golden temple reflected in a lake at sunrise
A racing car speeding through rain, motion blur
A cloud shaped like a rabbit over a green field
A diver meeting a giant sea turtle
A stained glass window of a rose
A baby penguin wearing a red scarf
A quiet village by the sea with white houses
A magic potion shop, shelves of glowing jars
A farmer's hands holding fresh vegetables
A skyscraper covered in hanging gardens
An hourglass with a galaxy inside
A tram on a steep street in the evening
A deer with flowers growing on its antlers
A picnic by the river, checked blanket, summer light
A dark forest path lit by fireflies
A retro poster for a trip to the moon
Rain on tropical leaves, close up
A chess game between a cat and a mouse
A blacksmith at work, sparks flying
A pastel sky over a calm sea with one small boat
A monk walking through an old stone corridor
A city skyline drawn with one single line
A bowl of strawberries painted in oil
A hummingbird in front of a bright red flower
An abandoned greenhouse taken over by plants
A family of ducks crossing a small bridge
A golden key in an old wooden box
A surfer inside a huge green wave
A village festival with colorful powder in the air
A clockwork butterfly on a gear
A foggy bridge with a single figure walking
A gingerbread house with sugar snow
A meteor shower over a desert camp
An ancient map with sea monsters drawn at the edges
A grand piano on an empty beach
A small bakery at night, warm light, falling snow
A knitted hedgehog on a wooden shelf
A marble statue covered in butterflies
A boat full of flowers on a calm canal
A mountain road winding through autumn forests
A mysterious door standing alone in a field
A cherry red telephone box in heavy snow
`
const MUSIC = `
A birthday song for my sister
Soft piano for a rainy evening, instrumental
A road trip song with big drums
Lofi beats for late study nights, instrumental
A slow love song with guitar
A Hindi love song with tabla and flute
An epic orchestral battle theme, instrumental
A lullaby for a newborn baby
A summer pop song about the beach
Jazz for a quiet dinner, instrumental
A wedding song for a first dance
A sad song about a last goodbye
Energetic workout music with heavy bass
A country song about coming home
Calm meditation music with soft bells, instrumental
A rap about never giving up
A funny song about a lazy cat
Retro synth music for a night drive, instrumental
An acoustic song about old friends
A Punjabi dance song for a party
A film score for a sunrise, slow strings, instrumental
A rock anthem for a football team
A song about the first day of rain
Peaceful guitar by the campfire, instrumental
A Spanish love song with trumpets
A house track that builds up slowly
A song for my mother on her birthday
Dark ambient music for a mystery game, instrumental
A happy ukulele song about sunshine
A graduation song about new beginnings
A blues song about an empty road
A disco song for the dance floor
Christmas song with sleigh bells and a choir
A song about missing someone far away
A fast punk song about Mondays
Fantasy tavern music with fiddle and drums, instrumental
A soul song about finding yourself again
A gentle Urdu ghazal about moonlight
A theme song for a cooking show
Chill music for a coffee shop, instrumental
A power ballad with a big chorus
A song for a long train ride
A children's song about counting stars
A dramatic piano piece that grows louder, instrumental
A reggae song about taking it slow
A trap beat with dark bells, instrumental
A song about two people who meet in the rain
A marching band tune, bright and proud, instrumental
A French song for a walk by the river
A techno track for the middle of the night
A folk song about a small village
A song to say sorry to a friend
Sitar and electronic beats together, instrumental
A boat song with a big group singing along
A dreamy song about flying
Suspense music for a chase scene, instrumental
A Korean pop song with a catchy hook
A song about a dog waiting at the door
Smooth saxophone after midnight, instrumental
A gospel song full of hope
A song for a proposal, soft and warm
A video game boss fight theme, instrumental
A song about growing up too fast
Deep sleep music with ocean waves, instrumental
A swing song from an old ballroom
A Tamil folk song with loud drums
A breakup song that ends happy
Morning yoga music with flute, instrumental
A metal song about a dragon
A song about dancing in the kitchen
A synth pop song about neon lights
Harp and strings for a fairy tale, instrumental
A song for the last day of school
A salsa for a hot summer night
A quiet song with only a voice and a piano
Lofi hip hop with rain and vinyl crackle, instrumental
A sea adventure theme with big brass, instrumental
A song about chasing a dream
A bossa nova for a lazy Sunday
A rap about my city at night
A song for two best friends
Minimal piano for reading, instrumental
A Japanese city pop song about a drive
A western theme with whistling and guitar, instrumental
A song about the stars and a promise
A hopeful song after a hard year
Festival music with dhol and claps
A drum and bass track for running, instrumental
An a cappella song about the sea
A song about a letter that was never sent
Comedy music for a clumsy hero, instrumental
A soft rock song about autumn
An Arabic song with oud and strings
A bright jingle for a small bakery
A song for a grandfather, warm and thankful
Space ambient music, slow and wide, instrumental
A pop song about texting too late
A tango full of tension, instrumental
A song for the winning team
A sleepy song for a rainy Sunday
Medieval court music with lute, instrumental
A song about leaving and coming back
A funk song with a groovy bass line
A country duet about a promise
Horror music with creaking strings, instrumental
A Hindi party song with a big drop
A song about planting a tree
Inspiring music for a presentation, instrumental
An indie song about a summer that ended
A qawwali with claps and harmonium
Classical waltz for a snowy night, instrumental
A song that sounds like a warm hug
Afrobeat with bright guitars and a happy chorus
A song about losing the map and finding the way
Slow R&B for late at night
A Diwali song full of lights and joy
Playful music for a puppy video, instrumental
A power workout song that shouts keep going
A choir singing about peace
A song about a night train and a stranger
`
const lines = (s: string) => s.trim().split('\n')
export const IDEAS: Record<Kind, string[]> = { image: lines(IMAGE), music: lines(MUSIC) }

const decks: Record<Kind, string[]> = { image: [], music: [] }
/** The next example. None comes back before all the others were shown. */
export function nextIdea(kind: Kind) {
  if (!decks[kind].length) decks[kind] = shuffle(IDEAS[kind])
  return decks[kind].pop()!
}
export function shuffle<T>(list: T[]) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
