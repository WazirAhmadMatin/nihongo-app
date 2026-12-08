// Wave 3 badge scenes: challenges, topics, goals and combos.
// Same parts and style as scenes.jsx; drawn in a 100×100 box, face circle at (50, 50) r 38.
import { Scene, Kitty, Sitting, Running, Arm, Paw, Flame, Spark, Bolt, SpeedLines, Stars,
  INK, FUR, PINK, WHITE, GREY, CHEETAH, SAKURA, GOLD, FLAME, FLAME2, SKY, MINT, RED, ink } from './scenes'

const LV = { N5: '#3d8bff', N4: '#e2558a', N3: '#1f9e6f', N2: '#d48a12', N1: '#7c5ce0' }
const PURPLE = '#7c5ce0', TEAL = '#1fb5b0', BROWN = '#a0683a', NAVY = '#2b2f6b'

// a mortarboard, drawn in head coordinates (inside <Kitty>)
const Cap = ({ color = INK }) => (
  <g>
    <path d="M-10 -18 v6 q10 5 20 0 v-6 z" fill={color} stroke={INK} strokeWidth="1.6" />
    <path d="M-20 -21 L0 -29 L20 -21 L0 -13 Z" fill={color} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
    <g className="m-sway" style={{ transformOrigin: '0% 0%' }}><path d="M0 -21 L13 -19 L14 -11" fill="none" stroke={GOLD} strokeWidth="1.8" strokeLinecap="round" /><circle cx="14" cy="-10" r="1.8" fill={GOLD} /></g>
  </g>
)

function Grad({ k, level }) {
  const col = LV[level]
  return (
    <Scene k={k} bg="sky" ground="grass">
      <g transform="translate(70 30)">
        <circle r="11" fill={col} stroke={INK} strokeWidth="2" className="m-pop" />
        <text y="4" textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="10" fill="#fff">{level}</text>
      </g>
      <Sitting x={42} y={72} s={0.9} />
      <g transform="rotate(-25 58 62)">
        <rect x="50" y="58" width="18" height="7" rx="3.5" fill={WHITE} stroke={INK} strokeWidth="1.8" />
        <path d="M58 58 v7" stroke={col} strokeWidth="2.6" />
      </g>
      <Arm from={[48, 66]} to={[56, 62]} bend={0.2} s={0.85} />
      <Kitty x={41} y={52} s={0.66} eyes="happy" mouth="smile"><Cap /></Kitty>
      <Spark x={24} y={34} s={0.45} /><Spark x={82} y={56} s={0.4} delay={0.7} />
    </Scene>
  )
}

export const SCENES3 = {
  grad_n5: () => <Grad k="grad_n5" level="N5" />,
  grad_n4: () => <Grad k="grad_n4" level="N4" />,
  grad_n3: () => <Grad k="grad_n3" level="N3" />,
  grad_n2: () => <Grad k="grad_n2" level="N2" />,
  grad_n1: () => <Grad k="grad_n1" level="N1" />,

  // meditating while the flames dance
  calm_under_fire: () => (
    <Scene k="calm_under_fire" bg="sunset" ground="sand">
      <path d="M50 22 a22 22 0 1 1 -16 6" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" opacity=".25" />
      <Flame x={20} y={68} s={0.42} /><Flame x={80} y={68} s={0.42} />
      <Sitting x={50} y={70} s={0.9} paws={false} />
      <path d="M38 76 q12 6 24 0" fill={FUR} stroke={INK} strokeWidth="2.2" />
      <Kitty x={50} y={52} s={0.68} eyes="closed" mouth="w" />
      <circle className="m-twinkle" cx="50" cy="30" r="2" fill="#fff" />
    </Scene>
  ),

  // four seasons, one cat
  four_seasons: () => (
    <Scene k="four_seasons" bg="sky" extra={
      <g>
        <rect x="10" y="10" width="40" height="40" fill="#ffe1ec" /><rect x="50" y="10" width="40" height="40" fill="#fff1c9" />
        <rect x="10" y="50" width="40" height="40" fill="#ffd9b8" /><rect x="50" y="50" width="40" height="40" fill="#dceaff" />
      </g>
    }>
      <g fill={SAKURA} stroke={INK} strokeWidth="1"><ellipse className="m-petal" cx="26" cy="26" rx="3" ry="2" /></g>
      <circle className="m-twinkle" cx="74" cy="26" r="5" fill={GOLD} stroke={INK} strokeWidth="1.4" />
      <path className="m-sway" d="M24 76 q6 -10 12 0 q-6 4 -12 0z" fill={FLAME} stroke={INK} strokeWidth="1.3" />
      <path className="m-twinkle" d="M76 70 v12 M70 76 h12 M72 72 l8 8 M80 72 l-8 8" stroke="#5ab0ff" strokeWidth="1.8" strokeLinecap="round" />
      <Sitting x={50} y={70} s={0.75} />
      <Kitty x={50} y={54} s={0.58} eyes="happy" mouth="smile" />
    </Scene>
  ),

  // magnifying glass over a kanji
  kanji_hunter: () => (
    <Scene k="kanji_hunter" bg="blossom">
      <rect x="42" y="26" width="30" height="36" rx="3" fill={WHITE} stroke={INK} strokeWidth="2" />
      <text x="57" y="51" textAnchor="middle" fontFamily="Klee One, serif" fontWeight="600" fontSize="20" fill={INK}>漢</text>
      <Sitting x={34} y={76} s={0.8} tail="left" />
      <Kitty x={32} y={58} s={0.6} eyes="focus" mouth="o" />
      <g className="m-sweep" style={{ transformOrigin: '0% 100%' }}>
        <Arm from={[40, 70]} to={[52, 58]} bend={0.2} s={0.8} />
        <circle cx="58" cy="46" r="9" fill="#bfe3ff" fillOpacity=".45" stroke={INK} strokeWidth="2.4" />
        <path d="M52 52 L48 57" stroke={BROWN} strokeWidth="3.6" strokeLinecap="round" />
      </g>
    </Scene>
  ),

  // backpack and map
  topic_explorer: () => (
    <Scene k="topic_explorer" bg="meadow" ground="grass">
      <g transform="rotate(-8 64 40)">
        <rect x="50" y="26" width="30" height="24" rx="2" fill="#fff6d8" stroke={INK} strokeWidth="2" />
        <path className="m-trail" d="M54 44 q6 -10 12 -4 t10 -8" fill="none" stroke={RED} strokeWidth="1.6" strokeDasharray="2 3" />
        <path d="M73 29 l4 4 M77 29 l-4 4" stroke={RED} strokeWidth="2" strokeLinecap="round" />
      </g>
      <rect x="22" y="56" width="14" height="18" rx="4" fill={MINT} stroke={INK} strokeWidth="2" />
      <Sitting x={36} y={72} s={0.85} />
      <Arm from={[42, 66]} to={[52, 50]} bend={0.15} s={0.8} />
      <Kitty x={36} y={54} s={0.62} eyes="star" mouth="smile" />
    </Scene>
  ),

  // a flag on a stack of books
  topic_master: () => (
    <Scene k="topic_master" bg="sky">
      <g stroke={INK} strokeWidth="1.8">
        <rect x="24" y="74" width="52" height="8" rx="2" fill={SKY} /><rect x="28" y="66" width="46" height="8" rx="2" fill={SAKURA} />
        <rect x="26" y="58" width="48" height="8" rx="2" fill={GOLD} />
      </g>
      <path d="M64 58 V26" {...ink} /><path className="m-flag" d="M64 26 L80 31 L64 36 Z" fill={MINT} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <Sitting x={44} y={46} s={0.62} />
      <Arm from={[50, 42]} to={[62, 34]} bend={0.15} s={0.75} />
      <Kitty x={43} y={33} s={0.48} eyes="happy" mouth="smile" />
    </Scene>
  ),

  // onigiri and sushi
  foodie_cat: () => (
    <Scene k="foodie_cat" bg="sunset" ground="floor">
      <ellipse cx="66" cy="76" rx="18" ry="5" fill={WHITE} stroke={INK} strokeWidth="2" />
      <g stroke={INK} strokeWidth="1.6"><rect x="54" y="68" width="10" height="7" rx="3" fill="#fff" /><rect x="54" y="66" width="10" height="3" rx="1.5" fill="#ff7a6b" />
        <rect x="68" y="68" width="10" height="7" rx="3" fill="#fff" /><rect x="68" y="66" width="10" height="3" rx="1.5" fill={GOLD} /></g>
      <Sitting x={36} y={70} s={0.85} paws={false} />
      <g className="m-bob">
        <path d="M44 56 L52 46 L60 56 Z" fill="#fff" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <rect x="47" y="51" width="10" height="5" fill={NAVY} />
      </g>
      <Arm from={[42, 64]} to={[48, 58]} bend={0.2} s={0.8} />
      <Kitty x={34} y={51} s={0.62} eyes="happy" mouth="tongue" />
      <path d="M58 38 L70 48 M60 36 L72 46" stroke={BROWN} strokeWidth="1.8" strokeLinecap="round" />
    </Scene>
  ),

  // suitcase and a train going by
  traveller_cat: () => (
    <Scene k="traveller_cat" bg="sky" ground="grass">
      <g transform="translate(-6 0)"><g className="m-train">
        <rect x="52" y="34" width="30" height="14" rx="4" fill={WHITE} stroke={INK} strokeWidth="2" />
        <path d="M52 41 h30" stroke={SKY} strokeWidth="3" /><rect x="56" y="37" width="5" height="4" fill="#bfe3ff" /><rect x="65" y="37" width="5" height="4" fill="#bfe3ff" />
      </g></g>
      <path d="M40 50 h50" stroke={INK} strokeWidth="1.6" />
      <rect x="54" y="62" width="18" height="16" rx="3" fill={RED} stroke={INK} strokeWidth="2" />
      <path d="M59 62 v-4 h8 v4" fill="none" stroke={INK} strokeWidth="2" /><path d="M54 70 h18" stroke={INK} strokeWidth="1.4" />
      <Sitting x={36} y={72} s={0.85} />
      <Arm from={[42, 66]} to={[58, 60]} bend={0.2} s={0.8} />
      <Kitty x={35} y={53} s={0.62} eyes="happy" mouth="smile">
        <path d="M-15 -14 q15 -12 30 0 q-15 -4 -30 0 z" fill="#f3d38c" stroke={INK} strokeWidth="1.6" />
      </Kitty>
    </Scene>
  ),

  // peeking out of a box
  curious_cat: () => (
    <Scene k="curious_cat" bg="mint" ground="floor">
      <Kitty x={50} y={58} s={0.7} eyes="up" mouth="o" />
      <path d="M26 64 L74 64 L74 88 L26 88 Z" fill="#d9a066" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M26 64 L18 56 L40 56 L46 64 M74 64 L82 56 L60 56 L54 64" fill="#e8b47a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <Paw x={38} y={64} s={0.5} /><Paw x={62} y={64} s={0.5} />
      <text className="m-pop" x="72" y="38" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="16" fill={PURPLE}>?</text>
    </Scene>
  ),

  // a dart in the bullseye
  goal_setter: () => (
    <Scene k="goal_setter" bg="sky">
      <g transform="translate(66 40)">
        <circle r="15" fill="#fff" stroke={INK} strokeWidth="2" /><circle r="10.5" fill={RED} /><circle r="6" fill="#fff" /><circle r="2.6" fill={RED} />
      </g>
      <g className="m-dart"><path d="M66 40 L80 26" stroke={INK} strokeWidth="2" /><path d="M78 24 l5 -2 -2 5 z" fill={MINT} stroke={INK} strokeWidth="1.2" /></g>
      <Sitting x={36} y={74} s={0.85} />
      <Arm from={[42, 68]} to={[52, 56]} bend={0.2} s={0.8} />
      <Kitty x={35} y={55} s={0.62} eyes="wink" mouth="smile" />
    </Scene>
  ),

  // the hourglass and the calendar
  countdown_cat: () => (
    <Scene k="countdown_cat" bg="blossom" ground="floor">
      <g transform="translate(68 48)">
        <rect x="-11" y="-20" width="22" height="4" rx="1.5" fill={BROWN} stroke={INK} strokeWidth="1.6" />
        <rect x="-11" y="16" width="22" height="4" rx="1.5" fill={BROWN} stroke={INK} strokeWidth="1.6" />
        <path d="M-8 -16 C-8 -4 8 -4 8 -16 M-8 16 C-8 4 8 4 8 16" fill="#e9f6ff" stroke={INK} strokeWidth="1.8" />
        <path d="M-6 -14 C-6 -8 6 -8 6 -14 Z" fill={GOLD} /><path d="M-7 15 C-5 9 5 9 7 15 Z" fill={GOLD} />
        <path className="m-sand" d="M0 -6 v12" stroke={GOLD} strokeWidth="1.6" strokeDasharray="2 2" />
      </g>
      <Sitting x={36} y={72} s={0.85} />
      <Kitty x={35} y={53} s={0.62} eyes="focus" mouth="grin" />
      <g transform="translate(22 30)"><rect x="-8" y="-7" width="16" height="14" rx="2" fill={WHITE} stroke={INK} strokeWidth="1.6" /><text y="4" textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="8" fill={RED}>30</text></g>
    </Scene>
  ),

  // a 合格 (pass) headband and a pencil
  exam_ready: () => (
    <Scene k="exam_ready" bg="gold" ground="floor">
      <rect x="54" y="62" width="26" height="18" rx="2" fill={WHITE} stroke={INK} strokeWidth="1.8" transform="rotate(-6 67 71)" />
      <path d="M58 68 h16 M58 73 h12" stroke={GREY} strokeWidth="1.6" transform="rotate(-6 67 71)" />
      <path className="m-check" d="M70 74 l3 3 l6 -7" fill="none" stroke={RED} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <Sitting x={38} y={72} s={0.88} />
      <Arm from={[44, 66]} to={[56, 64]} bend={0.15} s={0.8} />
      <Kitty x={37} y={53} s={0.64} eyes="focus" mouth="grin">
        <rect x="-21" y="-14" width="42" height="7" rx="2" fill="#fff" stroke={INK} strokeWidth="1.6" />
        <text y="-8.5" textAnchor="middle" fontFamily="Klee One, serif" fontWeight="700" fontSize="6.5" fill={RED}>合格</text>
      </Kitty>
      <Spark x={22} y={32} s={0.5} /><Spark x={78} y={32} s={0.45} delay={0.6} />
    </Scene>
  ),

  // ── combos ──
  ninja_cat: () => (
    <Scene k="ninja_cat" bg="night">
      <circle cx="72" cy="28" r="7" fill="#fff6c9" />
      <path d="M10 76 L36 66 L62 76 L90 66 L90 90 L10 90 Z" fill="#5a4a6b" stroke={INK} strokeWidth="2" />
      <Running x={44} y={60} s={0.82} fur="#3a3550" />
      <Kitty x={57} y={50} s={0.55} fur="#3a3550" eyes="focus" mouth="w" blush={false}>
        <rect x="-21" y="-8" width="42" height="8" fill={RED} stroke={INK} strokeWidth="1.4" />
        <path className="m-sway" d="M-21 -6 l-10 -4 M-21 -3 l-10 2" stroke={RED} strokeWidth="2.6" strokeLinecap="round" />
      </Kitty>
      <g transform="translate(78 48)"><path className="m-spin" d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z" fill={GREY} stroke={INK} strokeWidth="1.3" /></g>
    </Scene>
  ),

  samurai_cat: () => (
    <Scene k="samurai_cat" bg="sunset" ground="sand">
      <path className="m-sweep" style={{ transformOrigin: '0% 100%' }} d="M60 70 L84 30" stroke="#dfe6f2" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M58 72 l5 -3" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <Sitting x={42} y={72} s={0.88} />
      <Arm from={[48, 68]} to={[58, 70]} bend={0.1} s={0.8} />
      <Kitty x={41} y={53} s={0.64} eyes="closed" mouth="w">
        <path d="M-20 -8 C-20 -24 20 -24 20 -8 L24 -4 L-24 -4 Z" fill="#3a3550" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M-10 -20 L-16 -34 M10 -20 L16 -34" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      </Kitty>
    </Scene>
  ),

  scholar_cat: () => (
    <Scene k="scholar_cat" bg="mint" ground="floor">
      <g transform="rotate(-6 64 68)">
        <path d="M48 62 L64 66 L80 62 L80 80 L64 84 L48 80 Z" fill={WHITE} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M64 66 V84 M52 68 h8 M52 72 h8 M68 70 h8 M68 74 h8" stroke={GREY} strokeWidth="1.4" />
      </g>
      <g fill="#f3d38c" stroke={INK} strokeWidth="1.6"><rect x="18" y="30" width="8" height="22" rx="3" /><rect x="74" y="26" width="8" height="22" rx="3" /></g>
      <Sitting x={40} y={70} s={0.85} />
      <Arm from={[46, 64]} to={[52, 66]} bend={0.2} s={0.8} />
      <Kitty x={39} y={51} s={0.64} eyes="open" mouth="w">
        <g fill="#fff" fillOpacity=".3" stroke={INK} strokeWidth="1.6"><circle cx="-8" cy="-2" r="6" /><circle cx="8" cy="-2" r="6" /></g>
        <path d="M-2 -2 h4" stroke={INK} strokeWidth="1.6" />
      </Kitty>
    </Scene>
  ),

  phoenix_master: () => (
    <Scene k="phoenix_master" bg="sunset">
      <path className="m-wing" d="M46 64 C28 66 12 52 12 28 C22 38 28 38 32 36 C26 26 28 20 32 14 C38 28 44 36 48 48 Z" fill={FLAME} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path className="m-wing r" d="M54 64 C72 66 88 52 88 28 C78 38 72 38 68 36 C74 26 72 20 68 14 C62 28 56 36 52 48 Z" fill={FLAME} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M26 38 C32 48 40 54 46 56 M74 38 C68 48 60 54 54 56" stroke={FLAME2} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <g className="m-rise">
        <Sitting x={50} y={72} s={0.75} />
        <Kitty x={50} y={54} s={0.58} eyes="happy" mouth="smile">
          <path d="M-12 -16 L-12 -26 L-6 -20 L0 -28 L6 -20 L12 -26 L12 -16 Z" fill={GOLD} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        </Kitty>
      </g>
    </Scene>
  ),

  shadow_cat: () => (
    <Scene k="shadow_cat" bg="sky" extra={<g><rect x="10" y="10" width="40" height="80" fill={NAVY} /><Stars /><circle cx="28" cy="28" r="6" fill="#fff6c9" /><circle className="m-twinkle" cx="74" cy="26" r="7" fill={GOLD} stroke={INK} strokeWidth="1.4" /></g>}>
      <Sitting x={50} y={72} s={0.88} fur="#5b5470" />
      <path d="M50 58 v28" stroke={INK} strokeWidth="0" />
      <Kitty x={50} y={53} s={0.66} fur="#5b5470" eyes="wink" mouth="smile" />
    </Scene>
  ),

  sensei_cat: () => (
    <Scene k="sensei_cat" bg="mint">
      <rect x="44" y="22" width="40" height="30" rx="3" fill="#2f5d4a" stroke={INK} strokeWidth="2" />
      <text className="m-word" x="64" y="44" textAnchor="middle" fontFamily="Klee One, serif" fontWeight="600" fontSize="18" fill="#fff">あ</text>
      <Sitting x={36} y={74} s={0.85} />
      <path className="m-sweep" style={{ transformOrigin: '0% 100%' }} d="M44 62 L60 42" stroke={BROWN} strokeWidth="2.4" strokeLinecap="round" />
      <Arm from={[42, 68]} to={[46, 60]} bend={0.2} s={0.8} />
      <Kitty x={35} y={55} s={0.62} eyes="happy" mouth="w">
        <g fill="#fff" fillOpacity=".3" stroke={INK} strokeWidth="1.6"><circle cx="-8" cy="-2" r="5.6" /><circle cx="8" cy="-2" r="5.6" /></g>
      </Kitty>
    </Scene>
  ),

  festival_cat: () => (
    <Scene k="festival_cat" bg="night">
      <g stroke={GOLD} strokeWidth="1.8" strokeLinecap="round" className="m-burst">
        {[...Array(8)].map((_, i) => <path key={i} d="M70 28 l0 -9" transform={`rotate(${i * 45} 70 28)`} />)}
      </g>
      <g stroke={SAKURA} strokeWidth="1.6" strokeLinecap="round" className="m-burst b2">
        {[...Array(8)].map((_, i) => <path key={i} d="M28 34 l0 -7" transform={`rotate(${i * 45} 28 34)`} />)}
      </g>
      <Sitting x={48} y={74} s={0.88} fur={FUR} />
      <path d="M36 66 L60 66 L56 84 L40 84 Z" fill="#5ab0ff" stroke={INK} strokeWidth="1.8" opacity=".9" />
      <Kitty x={48} y={55} s={0.64} eyes="happy" mouth="smile" />
      <g className="m-sway" style={{ transformOrigin: '0% 100%' }}><path d="M62 70 L72 58" stroke={BROWN} strokeWidth="2" /><path d="M66 54 a8 8 0 0 1 12 8 z" fill={RED} stroke={INK} strokeWidth="1.6" /></g>
    </Scene>
  ),

  trickster_cat: () => (
    <Scene k="trickster_cat" bg="blossom" ground="floor">
      <rect x="56" y="62" width="20" height="18" rx="2" fill={PURPLE} stroke={INK} strokeWidth="2" />
      <path className="m-spring" d="M66 62 q-6 -3 0 -6 q6 -3 0 -6 q-6 -3 0 -6" fill="none" stroke={INK} strokeWidth="2" />
      <circle className="m-spring" cx="66" cy="40" r="5" fill={GOLD} stroke={INK} strokeWidth="1.8" />
      <Sitting x={34} y={72} s={0.85} />
      <Kitty x={33} y={53} s={0.62} eyes="wink" mouth="grin" />
      <Spark x={80} y={34} s={0.45} />
    </Scene>
  ),

  night_king: () => (
    <Scene k="night_king" bg="night">
      <path d="M72 22 a10 10 0 1 0 6 16 a8 8 0 1 1 -6 -16 z" fill="#fff6c9" />
      <Sitting x={48} y={74} s={0.9} fur="#5b5470" />
      <path d="M34 64 C30 80 66 80 62 64" fill="#6a3fa0" stroke={INK} strokeWidth="1.8" opacity=".9" />
      <Kitty x={48} y={55} s={0.66} fur="#5b5470" eyes="focus" mouth="grin">
        <path d="M-12 -16 L-12 -26 L-6 -20 L0 -28 L6 -20 L12 -26 L12 -16 Z" fill={GOLD} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      </Kitty>
    </Scene>
  ),

  lucky_charm: () => (
    <Scene k="lucky_charm" bg="gold">
      <g transform="translate(68 40)"><g className="m-sway" style={{ transformOrigin: '50% 0%' }}>
        <path d="M-9 -12 h18 v20 a9 9 0 0 1 -18 0 z" fill={RED} stroke={INK} strokeWidth="1.8" />
        <text y="2" textAnchor="middle" fontFamily="Klee One, serif" fontWeight="700" fontSize="6" fill={GOLD}>御守</text>
      </g></g>
      <g transform="translate(24 32)" fill={MINT} stroke={INK} strokeWidth="1.2">
        <circle cx="-3" cy="-3" r="3.4" /><circle cx="3" cy="-3" r="3.4" /><circle cx="-3" cy="3" r="3.4" /><circle cx="3" cy="3" r="3.4" />
      </g>
      <Sitting x={38} y={72} s={0.88} />
      <Arm from={[44, 66]} to={[60, 52]} bend={0.2} s={0.8} />
      <Kitty x={37} y={53} s={0.64} eyes="happy" mouth="smile" />
    </Scene>
  ),
}
