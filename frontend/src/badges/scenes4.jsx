// Wave 4 badge scenes: seasons, fun, the secret badges and the Maneki Legend.
// Same parts and style as scenes.jsx; drawn in a 100×100 box, face circle at (50, 50) r 38.
import { Scene, Kitty, Sitting, Running, Arm, Paw, Flame, Spark, Bolt, SpeedLines, Puffs, Stars,
  INK, FUR, PINK, WHITE, GREY, CHEETAH, SAKURA, GOLD, FLAME, FLAME2, SKY, MINT, RED, ink } from './scenes'

const PURPLE = '#7c5ce0', BROWN = '#a0683a', NAVY = '#2b2f6b', BLACKCAT = '#3a3550'
const FONT = 'Fredoka Variable, Fredoka, sans-serif', JP = 'Klee One, serif'

const PartyHat = ({ color = SAKURA }) => (
  <g><path d="M-8 -14 L0 -34 L8 -14 Z" fill={color} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
    <circle className="m-twinkle" cx="0" cy="-35" r="2.6" fill={GOLD} stroke={INK} strokeWidth="1" /></g>
)
const Headband = ({ color = RED }) => <rect x="-21" y="-13" width="42" height="5" rx="2" fill={color} stroke={INK} strokeWidth="1.4" />

export const SCENES4 = {
  // ── seasons ──
  new_year_cat: () => (
    <Scene k="new_year_cat" bg="sunset" ground="sand">
      <circle className="m-glow" cx="50" cy="40" r="14" fill="#ffb347" opacity=".6" />
      <g stroke={INK} strokeWidth="1.6">
        <path d="M70 80 L70 48 M76 80 L76 42 M82 80 L82 52" stroke="#4f9a54" strokeWidth="4.5" strokeLinecap="round" />
        <rect x="66" y="72" width="20" height="10" rx="2" fill={BROWN} />
      </g>
      <Sitting x={38} y={72} s={0.88} />
      <Kitty x={37} y={53} s={0.64} eyes="happy" mouth="smile" />
      <text className="m-pop" x="22" y="32" fontFamily={JP} fontWeight="700" fontSize="12" fill={RED}>新年</text>
    </Scene>
  ),

  sakura_season: () => (
    <Scene k="sakura_season" bg="blossom" ground="grass">
      <g fill={SAKURA} stroke={INK} strokeWidth="1.6"><circle cx="28" cy="24" r="10" /><circle cx="44" cy="18" r="10" /><circle cx="60" cy="22" r="9" /></g>
      <g fill={SAKURA} stroke={INK} strokeWidth=".8">
        <ellipse className="m-petal" cx="36" cy="40" rx="2.6" ry="1.7" /><ellipse className="m-petal p2" cx="62" cy="44" rx="2.6" ry="1.7" /><ellipse className="m-petal p3" cx="48" cy="36" rx="2.4" ry="1.6" />
      </g>
      <rect x="20" y="74" width="60" height="8" rx="2" fill="#ff8f8f" stroke={INK} strokeWidth="1.6" />
      <g transform="translate(64 66)"><circle r="4" fill="#fff" stroke={INK} strokeWidth="1.3" /><circle cy="-7" r="4" fill={SAKURA} stroke={INK} strokeWidth="1.3" /><circle cy="-14" r="4" fill={MINT} stroke={INK} strokeWidth="1.3" /><path d="M0 4 v-22" stroke={BROWN} strokeWidth="1.2" /></g>
      <Sitting x={40} y={66} s={0.75} />
      <Kitty x={40} y={50} s={0.56} eyes="happy" mouth="tongue" />
    </Scene>
  ),

  summer_festival: () => (
    <Scene k="summer_festival" bg="night">
      <g className="m-sway" style={{ transformOrigin: '50% 0%' }}><path d="M24 14 v6" stroke={INK} /><ellipse cx="24" cy="28" rx="7" ry="8" fill={RED} stroke={INK} strokeWidth="1.6" /></g>
      <g className="m-sway" style={{ transformOrigin: '50% 0%', animationDelay: '.6s' }}><path d="M76 14 v6" stroke={INK} /><ellipse cx="76" cy="28" rx="7" ry="8" fill={GOLD} stroke={INK} strokeWidth="1.6" /></g>
      <Sitting x={46} y={74} s={0.88} />
      <path d="M34 66 L58 66 L54 86 L38 86 Z" fill="#5ab0ff" stroke={INK} strokeWidth="1.8" />
      <path d="M40 70 l4 4 M50 72 l4 4" stroke="#fff" strokeWidth="1.4" />
      <Kitty x={46} y={55} s={0.64} eyes="happy" mouth="smile" />
      <g transform="translate(70 64)"><path d="M-6 -8 h12 l2 14 a8 6 0 0 1 -16 0 z" fill="#bfe3ff" fillOpacity=".8" stroke={INK} strokeWidth="1.4" /><path className="m-swim" d="M-2 0 q3 -3 5 0 q-2 3 -5 0 l-3 -2 v4 z" fill={FLAME} /></g>
      <Arm from={[54, 70]} to={[66, 62]} bend={0.2} s={0.75} />
    </Scene>
  ),

  tsukimi_cat: () => (
    <Scene k="tsukimi_cat" bg="night" ground="grass">
      <circle className="m-glow" cx="64" cy="30" r="12" fill="#fff6c9" stroke={INK} strokeWidth="1.6" />
      <g stroke="#d8c48a" strokeWidth="1.6" strokeLinecap="round"><path className="m-sway" style={{ transformOrigin: '50% 100%' }} d="M82 82 Q80 62 86 50 M78 82 Q76 66 72 56" /></g>
      <g transform="translate(74 74)">
        <path d="M-9 6 h18 l-3 4 h-12 z" fill={BROWN} stroke={INK} strokeWidth="1.2" />
        <g fill="#fff" stroke={INK} strokeWidth="1"><circle cx="-4" cy="2" r="3.4" /><circle cx="3" cy="2" r="3.4" /><circle cx="-0.5" cy="-4" r="3.4" /></g>
      </g>
      <Sitting x={38} y={70} s={0.85} />
      <Kitty x={37} y={52} s={0.62} eyes="up" mouth="o" />
    </Scene>
  ),

  weekend_warrior: () => (
    <Scene k="weekend_warrior" bg="sky">
      <g transform="translate(68 34)">
        <rect x="-14" y="-12" width="28" height="24" rx="3" fill={WHITE} stroke={INK} strokeWidth="1.8" />
        <rect x="-14" y="-12" width="28" height="7" rx="3" fill={PURPLE} />
        <text x="-7" y="7" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="7" fill={SKY}>土</text>
        <text x="7" y="7" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="7" fill={RED}>日</text>
      </g>
      <Sitting x={40} y={74} s={0.88} />
      <Arm from={[46, 68]} to={[56, 56]} bend={0.2} s={0.82} />
      <Kitty x={39} y={55} s={0.64} eyes="focus" mouth="grin"><Headband /></Kitty>
    </Scene>
  ),

  jlpt_day: () => (
    <Scene k="jlpt_day" bg="sky" ground="floor">
      <rect x="48" y="62" width="34" height="20" rx="2" fill={WHITE} stroke={INK} strokeWidth="1.8" transform="rotate(-5 65 72)" />
      <g transform="rotate(-5 65 72)"><path d="M52 68 h24 M52 72 h18 M52 76 h22" stroke={GREY} strokeWidth="1.4" /><circle cx="56" cy="68" r="1.6" fill={INK} /></g>
      <Sitting x={34} y={72} s={0.85} />
      <Arm from={[40, 66]} to={[54, 64]} bend={0.2} s={0.8} />
      <Kitty x={33} y={53} s={0.62} eyes="focus" mouth="w" />
      <g transform="translate(72 30)"><path d="M-6 -9 h12 v14 a6 6 0 0 1 -12 0 z" fill={RED} stroke={INK} strokeWidth="1.4" /><text y="2" textAnchor="middle" fontFamily={JP} fontWeight="700" fontSize="5" fill={GOLD}>合格</text></g>
    </Scene>
  ),

  // ── fun ──
  first_step: () => (
    <Scene k="first_step" bg="meadow" ground="grass">
      <g fill="#d68f43" opacity=".7">
        <g className="m-step"><ellipse cx="22" cy="80" rx="3" ry="2.4" /><circle cx="20" cy="76.5" r="1" /><circle cx="22.5" cy="76" r="1" /><circle cx="25" cy="76.8" r="1" /></g>
        <g className="m-step s2"><ellipse cx="34" cy="76" rx="3" ry="2.4" /><circle cx="32" cy="72.5" r="1" /><circle cx="34.5" cy="72" r="1" /><circle cx="37" cy="72.8" r="1" /></g>
      </g>
      <Running x={58} y={66} s={0.7} />
      <Kitty x={70} y={56} s={0.48} eyes="star" mouth="smile" />
    </Scene>
  ),

  word_collector: () => (
    <Scene k="word_collector" bg="sky">
      <g fontFamily={JP} fontWeight="600" fill={INK}>
        <text className="m-word" x="60" y="28" fontSize="11">あ</text><text className="m-word w2" x="74" y="40" fontSize="10">き</text>
        <text className="m-word w3" x="66" y="52" fontSize="10">ね</text>
      </g>
      <g className="m-sweep" style={{ transformOrigin: '0% 100%' }}>
        <path d="M44 66 L62 42" stroke={BROWN} strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="66" cy="36" rx="10" ry="7" fill="#fff" fillOpacity=".5" stroke={INK} strokeWidth="1.8" transform="rotate(-35 66 36)" />
      </g>
      <Sitting x={36} y={74} s={0.85} />
      <Arm from={[42, 68]} to={[46, 62]} bend={0.2} s={0.8} />
      <Kitty x={35} y={55} s={0.62} eyes="star" mouth="smile" />
    </Scene>
  ),

  night_owl: () => (
    <Scene k="night_owl" bg="night" ground="floor">
      <path d="M72 76 V50 M64 50 h16 L76 40 h-8 Z" stroke={INK} strokeWidth="1.8" fill={GOLD} />
      <circle className="m-glow" cx="72" cy="48" r="9" fill="#ffe28a" opacity=".5" />
      <rect x="46" y="70" width="22" height="8" rx="2" fill={SAKURA} stroke={INK} strokeWidth="1.6" />
      <Sitting x={36} y={70} s={0.85} />
      <Kitty x={35} y={51} s={0.62} eyes="open" mouth="o" />
    </Scene>
  ),

  early_bird: () => (
    <Scene k="early_bird" bg="sunset" ground="grass">
      <circle cx="50" cy="78" r="16" fill="#ffd166" opacity=".8" />
      <Sitting x={50} y={72} s={0.88} paws={false} />
      <Arm from={[42, 64]} to={[30, 44]} bend={-0.1} s={0.8} /><Arm from={[58, 64]} to={[70, 44]} bend={0.1} s={0.8} />
      <Kitty x={50} y={53} s={0.64} eyes="closed" mouth="o">
        <g transform="translate(4 -24)"><g className="m-hop"><ellipse rx="6" ry="5" fill={SKY} stroke={INK} strokeWidth="1.4" /><circle cx="2" cy="-1" r="1" fill={INK} /><path d="M6 0 l4 1 -4 1z" fill={GOLD} /></g></g>
      </Kitty>
    </Scene>
  ),

  // ── secret ──
  butterfingers: () => (
    <Scene k="butterfingers" bg="water" ground="floor">
      <g className="m-fall"><path d="M58 50 q10 -8 20 0 q-10 8 -20 0 z M78 50 l6 -5 v10 z" fill="#8fc8ff" stroke={INK} strokeWidth="1.6" /><circle cx="62" cy="49" r="1" fill={INK} /></g>
      <Sitting x={38} y={72} s={0.88} />
      <Arm from={[44, 66]} to={[54, 56]} bend={0.2} s={0.8} />
      <Kitty x={37} y={53} s={0.64} eyes="open" mouth="o" />
      <path className="m-sweat" d="M24 42 q-2 4 0 5 q2 -1 0 -5z" fill={SKY} stroke={INK} strokeWidth="1" />
    </Scene>
  ),

  lucky_cat: () => (
    <Scene k="lucky_cat" bg="mint" ground="grass">
      <g transform="translate(68 38)"><g fill={MINT} stroke={INK} strokeWidth="1.4" className="m-spin-slow">
        <circle cx="-4" cy="-4" r="5" /><circle cx="4" cy="-4" r="5" /><circle cx="-4" cy="4" r="5" /><circle cx="4" cy="4" r="5" />
      </g></g>
      <Sitting x={38} y={72} s={0.88} />
      <Arm from={[44, 66]} to={[58, 48]} bend={0.2} s={0.8} />
      <Kitty x={37} y={53} s={0.64} eyes="wink" mouth="smile" />
      <Spark x={24} y={32} s={0.45} /><Spark x={82} y={62} s={0.4} delay={0.6} />
    </Scene>
  ),

  dj_cat: () => (
    <Scene k="dj_cat" bg="storm">
      <rect x="22" y="70" width="56" height="12" rx="3" fill="#4b4f7a" stroke={INK} strokeWidth="1.8" />
      <circle className="m-spin" cx="38" cy="70" r="8" fill="#1f2340" stroke={INK} strokeWidth="1.6" strokeDasharray="4 2" />
      <circle className="m-spin" cx="62" cy="70" r="8" fill="#1f2340" stroke={INK} strokeWidth="1.6" strokeDasharray="4 2" />
      <Kitty x={50} y={46} s={0.66} eyes="closed" mouth="smile">
        <path d="M-22 0 C-22 -30 22 -30 22 0" fill="none" stroke={INK} strokeWidth="3" />
        <rect x="-26" y="-4" width="8" height="12" rx="3" fill={RED} stroke={INK} strokeWidth="1.4" />
        <rect x="18" y="-4" width="8" height="12" rx="3" fill={RED} stroke={INK} strokeWidth="1.4" />
      </Kitty>
      <g fontFamily={FONT} fontWeight="700" fill={GOLD}><text className="m-zz" x="74" y="36" fontSize="10">♪</text><text className="m-zz z2" x="20" y="36" fontSize="9">♫</text></g>
    </Scene>
  ),

  night_marathon: () => (
    <Scene k="night_marathon" bg="night" ground="grass">
      <circle cx="72" cy="26" r="6" fill="#fff6c9" />
      <Running x={46} y={66} s={0.82} />
      <Kitty x={59} y={56} s={0.54} eyes="closed" mouth="o"><Headband color={MINT} /></Kitty>
      <Puffs x={28} y={76} />
    </Scene>
  ),

  comeback_kid: () => (
    <Scene k="comeback_kid" bg="sky" ground="grass">
      <ellipse cx="50" cy="78" rx="22" ry="7" fill="#5a3a22" stroke={INK} strokeWidth="2" />
      <g className="m-climb"><Kitty x={50} y={66} s={0.62} eyes="focus" mouth="grin" /></g>
      <Paw x={34} y={76} s={0.55} /><Paw x={66} y={76} s={0.55} />
      <path className="m-arrow" d="M76 48 l5 -7 5 7 M81 41 v14" fill="none" stroke={MINT} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </Scene>
  ),

  midnight_cat: () => (
    <Scene k="midnight_cat" bg="night">
      <circle cx="50" cy="62" r="20" fill={WHITE} stroke={INK} strokeWidth="2.4" />
      <path d="M50 62 V46" stroke={INK} strokeWidth="2.6" strokeLinecap="round" /><path d="M50 62 V50" stroke={RED} strokeWidth="1.8" strokeLinecap="round" />
      <text x="50" y="52" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="6" fill={INK} opacity=".5">12</text>
      <Kitty x={50} y={34} s={0.5} eyes="open" mouth="o" />
      <Paw x={40} y={42} s={0.45} /><Paw x={60} y={42} s={0.45} />
    </Scene>
  ),

  lunch_break: () => (
    <Scene k="lunch_break" bg="sunset" ground="floor">
      <rect x="50" y="64" width="30" height="18" rx="3" fill={RED} stroke={INK} strokeWidth="1.8" />
      <rect x="53" y="67" width="11" height="12" rx="2" fill="#fff" /><circle cx="58.5" cy="73" r="2" fill={RED} />
      <g fill={MINT}><circle cx="69" cy="71" r="2.4" /><circle cx="75" cy="74" r="2.4" /></g>
      <Sitting x={36} y={72} s={0.85} />
      <Arm from={[42, 66]} to={[52, 64]} bend={0.2} s={0.8} />
      <Kitty x={35} y={53} s={0.62} eyes="happy" mouth="tongue" />
    </Scene>
  ),

  friday_13: () => (
    <Scene k="friday_13" bg="storm">
      <g transform="translate(72 30)"><rect x="-10" y="-10" width="20" height="20" rx="2" fill={WHITE} stroke={INK} strokeWidth="1.6" /><rect x="-10" y="-10" width="20" height="6" fill={RED} /><text y="7" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="9" fill={INK}>13</text></g>
      <Sitting x={42} y={72} s={0.9} fur={BLACKCAT} />
      <Kitty x={41} y={53} s={0.66} fur={BLACKCAT} eyes="focus" mouth="w" blush={false} />
      <Bolt x={22} y={36} s={0.4} />
    </Scene>
  ),

  cat_day: () => (
    <Scene k="cat_day" bg="blossom" ground="grass">
      <Kitty x={28} y={64} s={0.44} eyes="happy" mouth="smile" />
      <Kitty x={50} y={58} s={0.5} fur={GREY} eyes="happy" mouth="smile" />
      <Kitty x={72} y={64} s={0.44} fur="#5b5470" eyes="happy" mouth="smile" />
      <g fontFamily={JP} fontWeight="700" fill={PURPLE} fontSize="7">
        <text className="m-zz" x="20" y="42">にゃん</text><text className="m-zz z2" x="42" y="32">にゃん</text><text className="m-zz" style={{ animationDelay: '1.6s' }} x="64" y="42">にゃん</text>
      </g>
    </Scene>
  ),

  birthday_cat: () => (
    <Scene k="birthday_cat" bg="blossom" ground="floor">
      <rect x="52" y="64" width="28" height="16" rx="3" fill="#fff" stroke={INK} strokeWidth="1.8" />
      <path d="M52 70 q7 4 14 0 t14 0" fill="none" stroke={SAKURA} strokeWidth="2.4" />
      <path d="M66 64 v-8" stroke={SKY} strokeWidth="2.4" /><Flame x={66} y={52} s={0.2} />
      <Sitting x={34} y={72} s={0.85} />
      <Kitty x={33} y={53} s={0.62} eyes="happy" mouth="smile"><PartyHat /></Kitty>
    </Scene>
  ),

  lucky_seven: () => (
    <Scene k="lucky_seven" bg="gold" ground="floor">
      <rect x="44" y="34" width="38" height="40" rx="5" fill={RED} stroke={INK} strokeWidth="2" />
      <rect x="48" y="42" width="30" height="14" rx="2" fill={WHITE} stroke={INK} strokeWidth="1.4" />
      <text className="m-pop" x="63" y="53" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="10" fill={RED}>777</text>
      <path d="M82 44 h4 v-10" stroke={INK} strokeWidth="2" fill="none" /><circle cx="86" cy="32" r="3" fill={GOLD} stroke={INK} strokeWidth="1.2" />
      <Kitty x={28} y={60} s={0.5} eyes="star" mouth="smile" />
    </Scene>
  ),

  same_again: () => (
    <Scene k="same_again" bg="mint" ground="floor">
      <rect x="54" y="30" width="26" height="44" rx="12" fill="#e9f6ff" stroke={INK} strokeWidth="2" />
      <Kitty x={67} y={50} s={0.42} eyes="open" mouth="o" />
      <Sitting x={34} y={72} s={0.82} />
      <Kitty x={33} y={54} s={0.6} eyes="open" mouth="o" />
    </Scene>
  ),

  zero_hero: () => (
    <Scene k="zero_hero" bg="sky" ground="floor">
      <path d="M28 56 L72 56 L72 82 L28 82 Z" fill="#d9a066" stroke={INK} strokeWidth="2.2" />
      <path d="M28 56 L22 48 L48 48 L50 56 M72 56 L78 48 L52 48 L50 56" fill="#e8b47a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <g className="m-peek"><circle cx="44" cy="62" r="2.6" fill={INK} /><circle cx="56" cy="62" r="2.6" fill={INK} /></g>
      <text x="50" y="40" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="12" fill={RED}>0</text>
    </Scene>
  ),

  phoenix_quiz: () => (
    <Scene k="phoenix_quiz" bg="sunset">
      <Flame x={50} y={80} s={0.55} />
      <g className="m-rise">
        <Sitting x={50} y={58} s={0.7} />
        <Kitty x={50} y={42} s={0.52} eyes="star" mouth="smile" />
      </g>
      <text className="m-pop" x="68" y="34" textAnchor="middle" fontFamily={FONT} fontWeight="700" fontSize="10" fill={RED}>100</text>
    </Scene>
  ),

  photo_finish: () => (
    <Scene k="photo_finish" bg="sky" ground="grass">
      <path d="M70 34 V82 M70 40 C64 52 64 60 70 72" stroke={INK} strokeWidth="2" fill="none" />
      <path d="M70 40 C74 52 74 60 70 72" stroke={RED} strokeWidth="2" fill="none" strokeDasharray="3 2" />
      <g transform="rotate(10 48 60)"><Running x={46} y={62} s={0.85} fast /></g>
      <Kitty x={62} y={54} s={0.55} eyes="focus" mouth="grin" />
      <SpeedLines x={24} y={58} color="#fff" />
    </Scene>
  ),

  lightning_paws: () => (
    <Scene k="lightning_paws" bg="storm">
      <Sitting x={44} y={72} s={0.88} />
      <g className="m-blur"><Arm from={[50, 66]} to={[64, 54]} bend={0.2} s={0.8} /></g>
      <Kitty x={43} y={53} s={0.64} eyes="star" mouth="o" />
      <Bolt x={74} y={42} s={0.7} />
    </Scene>
  ),

  overthinker: () => (
    <Scene k="overthinker" bg="sky">
      <g className="m-spin-slow" fill="none" stroke={PURPLE} strokeWidth="1.8" strokeLinecap="round">
        <path d="M66 30 a4 4 0 1 1 4 4 a7 7 0 1 1 -7 -7 a10 10 0 1 1 10 10" />
      </g>
      <Sitting x={42} y={74} s={0.85} />
      <Arm from={[48, 68]} to={[50, 60]} bend={0.3} s={0.8} />
      <Kitty x={41} y={55} s={0.62} eyes="up" mouth="w" />
    </Scene>
  ),

  hat_trick: () => (
    <Scene k="hat_trick" bg="gold">
      <Sitting x={50} y={76} s={0.88} />
      <Kitty x={50} y={60} s={0.62} eyes="happy" mouth="smile">
        <g className="m-wobble">
          <rect x="-12" y="-24" width="24" height="10" rx="2" fill={PURPLE} stroke={INK} strokeWidth="1.6" />
          <rect x="-9" y="-36" width="18" height="12" rx="2" fill={RED} stroke={INK} strokeWidth="1.6" />
          <rect x="-6" y="-46" width="12" height="10" rx="2" fill={SKY} stroke={INK} strokeWidth="1.6" />
        </g>
      </Kitty>
    </Scene>
  ),

  marathon_cat: () => (
    <Scene k="marathon_cat" bg="sky" ground="grass">
      <Sitting x={50} y={74} s={0.88} />
      <path d="M40 60 L50 70 L60 60" fill="none" stroke={RED} strokeWidth="2.4" />
      <circle className="m-sway" style={{ transformOrigin: '50% 0%' }} cx="50" cy="74" r="6" fill={GOLD} stroke={INK} strokeWidth="1.6" />
      <Kitty x={50} y={53} s={0.64} eyes="happy" mouth="smile"><Headband color={MINT} /></Kitty>
      <Spark x={24} y={36} s={0.45} /><Spark x={76} y={36} s={0.45} delay={0.6} />
    </Scene>
  ),

  cat_lover: () => (
    <Scene k="cat_lover" bg="blossom">
      <Sitting x={50} y={74} s={0.88} />
      <Kitty x={50} y={55} s={0.64} eyes="happy" mouth="smile" />
      {[[24, 34], [76, 32], [26, 64], [76, 66]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(.4)`}><path className="m-heart" style={{ animationDelay: `${i * 0.3}s` }} d="M0 -4 C-4 -10 -12 -8 -10 0 C-8 6 0 10 0 10 C0 10 8 6 10 0 C12 -8 4 -10 0 -4 Z" fill="#ff5d8f" stroke={INK} strokeWidth="3" /></g>
      ))}
    </Scene>
  ),

  crazy_cat_lover: () => (
    <Scene k="crazy_cat_lover" bg="blossom">
      <Kitty x={50} y={76} s={0.58} eyes="happy" mouth="smile" />
      <Kitty x={50} y={56} s={0.5} fur={GREY} eyes="closed" mouth="w" />
      <Kitty x={50} y={38} s={0.42} fur="#5b5470" eyes="wink" mouth="smile" />
      <g className="m-wobble"><Kitty x={50} y={24} s={0.32} fur={CHEETAH} spots eyes="star" mouth="o" /></g>
    </Scene>
  ),

  silent_study: () => (
    <Scene k="silent_study" bg="mint">
      <g transform="translate(72 30)"><path d="M-8 -3 h4 l6 -6 v18 l-6 -6 h-4 z" fill={GREY} stroke={INK} strokeWidth="1.4" /><path d="M4 -4 l6 8 M10 -4 l-6 8" stroke={RED} strokeWidth="2" strokeLinecap="round" /></g>
      <Sitting x={44} y={74} s={0.88} />
      <Arm from={[50, 68]} to={[46, 58]} bend={0.3} s={0.78} />
      <Kitty x={43} y={53} s={0.64} eyes="closed" mouth="w" />
    </Scene>
  ),

  panic_lover: () => (
    <Scene k="panic_lover" bg="storm">
      <Sitting x={44} y={74} s={0.88} />
      <Kitty x={43} y={54} s={0.64} eyes="star" mouth="o" />
      <path className="m-beat" d="M72 34 C68 28 60 30 62 38 C64 44 72 48 72 48 C72 48 80 44 82 38 C84 30 76 28 72 34 Z" fill="#ff5d8f" stroke={INK} strokeWidth="1.8" />
      <Bolt x={22} y={34} s={0.4} /><path className="m-sweat" d="M58 40 q-2 4 0 5 q2 -1 0 -5z" fill={SKY} stroke={INK} strokeWidth="1" />
    </Scene>
  ),

  pet_the_cat: () => (
    <Scene k="pet_the_cat" bg="sunset">
      <Sitting x={50} y={74} s={0.9} />
      <Kitty x={50} y={56} s={0.68} eyes="closed" mouth="smile" />
      <g className="m-pet"><Paw x={50} y={30} s={0.7} rot={180} fill={GREY} /></g>
      <g transform="translate(76 46) scale(.35)"><path className="m-heart" d="M0 -4 C-4 -10 -12 -8 -10 0 C-8 6 0 10 0 10 C0 10 8 6 10 0 C12 -8 4 -10 0 -4 Z" fill="#ff5d8f" stroke={INK} strokeWidth="3" /></g>
    </Scene>
  ),

  annoyed_cat: () => (
    <Scene k="annoyed_cat" bg="sunset">
      <Sitting x={50} y={74} s={0.9} />
      <Kitty x={50} y={56} s={0.68} eyes="focus" mouth="grin">
        <path d="M-12 -2 h8 M4 -2 h8" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      </Kitty>
      <g fill="#fff" stroke={INK} strokeWidth="1.2"><circle className="m-puff" cx="70" cy="34" r="4" /><circle className="m-puff p2" cx="76" cy="28" r="3" /></g>
      <path d="M26 30 l6 4 M24 38 l7 1" stroke={RED} strokeWidth="2" strokeLinecap="round" />
    </Scene>
  ),

  detective: () => (
    <Scene k="detective" bg="sky">
      <Sitting x={40} y={74} s={0.88} />
      <Kitty x={39} y={55} s={0.64} eyes="focus" mouth="w">
        <path d="M-22 -10 C-22 -28 22 -28 22 -10 Z" fill="#a88454" stroke={INK} strokeWidth="1.6" />
        <path d="M-26 -10 h52" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      </Kitty>
      <g className="m-sweep" style={{ transformOrigin: '0% 100%' }}>
        <Arm from={[46, 68]} to={[56, 58]} bend={0.2} s={0.8} />
        <circle cx="64" cy="48" r="9" fill="#bfe3ff" fillOpacity=".45" stroke={INK} strokeWidth="2.4" />
        <path d="M58 54 L54 59" stroke={BROWN} strokeWidth="3.6" strokeLinecap="round" />
      </g>
    </Scene>
  ),

  night_mode: () => (
    <Scene k="night_mode" bg="night">
      <Sitting x={50} y={74} s={0.9} fur={BLACKCAT} />
      <Kitty x={50} y={55} s={0.68} fur={BLACKCAT} eyes="open" mouth="w" blush={false}>
        <g className="m-glow"><circle cx="-8" cy="-2" r="4.6" fill="#ffe14d" /><circle cx="8" cy="-2" r="4.6" fill="#ffe14d" /></g>
        <path d="M-8 -5 v6 M8 -5 v6" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      </Kitty>
    </Scene>
  ),

  explorer: () => (
    <Scene k="explorer" bg="meadow" ground="grass">
      <Sitting x={44} y={74} s={0.88} />
      <Arm from={[38, 68]} to={[38, 56]} bend={0.2} s={0.78} /><Arm from={[50, 68]} to={[50, 56]} bend={-0.2} s={0.78} />
      <Kitty x={44} y={55} s={0.64} eyes="open" mouth="o">
        <g fill={INK}><rect x="-14" y="-8" width="10" height="11" rx="3" /><rect x="4" y="-8" width="10" height="11" rx="3" /><rect x="-4" y="-5" width="8" height="4" /></g>
        <g fill={SKY}><circle cx="-9" cy="-3" r="3" /><circle cx="9" cy="-3" r="3" /></g>
      </Kitty>
      <g className="m-drift"><path d="M72 34 l6 -3 6 3" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" /></g>
    </Scene>
  ),

  analyst: () => (
    <Scene k="analyst" bg="mint" ground="floor">
      <rect x="50" y="28" width="32" height="30" rx="2" fill={WHITE} stroke={INK} strokeWidth="1.8" />
      <g fill={SKY} stroke={INK} strokeWidth="1"><rect className="m-bar" x="55" y="44" width="5" height="10" /><rect className="m-bar b2" x="63" y="38" width="5" height="16" /><rect className="m-bar b3" x="71" y="34" width="5" height="20" /></g>
      <Sitting x={34} y={74} s={0.85} />
      <Arm from={[40, 68]} to={[52, 56]} bend={0.2} s={0.78} />
      <Kitty x={33} y={55} s={0.62} eyes="focus" mouth="w" />
    </Scene>
  ),

  rewind: () => (
    <Scene k="rewind" bg="sky">
      <g transform="translate(68 36)">
        <circle r="12" fill={WHITE} stroke={INK} strokeWidth="2" />
        <path className="m-rewind" d="M0 0 V-8 M0 0 l5 3" stroke={INK} strokeWidth="2" strokeLinecap="round" />
        <path d="M-14 -4 a14 14 0 0 1 10 -10 l-1 4 M-4 -14 l4 2" fill="none" stroke={PURPLE} strokeWidth="2" strokeLinecap="round" />
      </g>
      <Sitting x={38} y={74} s={0.88} />
      <Kitty x={37} y={55} s={0.64} eyes="up" mouth="o" />
    </Scene>
  ),

  same_mistake: () => (
    <Scene k="same_mistake" bg="sky">
      <Sitting x={50} y={74} s={0.9} />
      <Kitty x={50} y={55} s={0.68} eyes="closed" mouth="w" />
      <Arm from={[56, 68]} to={[48, 52]} bend={0.3} s={0.8} />
      <text className="m-pop" x="64" y="36" fontFamily={JP} fontWeight="700" fontSize="11" fill={RED}>×5</text>
    </Scene>
  ),

  nemesis: () => (
    <Scene k="nemesis" bg="sunset" ground="grass">
      <g transform="translate(70 52)"><rect x="-12" y="-16" width="24" height="30" rx="4" fill={WHITE} stroke={INK} strokeWidth="2" /><text y="5" textAnchor="middle" fontFamily={JP} fontWeight="700" fontSize="16" fill={INK}>語</text>
        <circle cx="-5" cy="-10" r="1.4" fill={INK} /><circle cx="5" cy="-10" r="1.4" fill={INK} /></g>
      <Sitting x={34} y={72} s={0.85} />
      <Arm from={[40, 66]} to={[56, 58]} bend={0.1} s={0.8} />
      <Kitty x={33} y={53} s={0.62} eyes="happy" mouth="grin" />
      <Spark x={52} y={40} s={0.5} />
    </Scene>
  ),

  quitter_not: () => (
    <Scene k="quitter_not" bg="sky" ground="grass">
      <rect x="58" y="60" width="18" height="16" rx="3" fill={SKY} stroke={INK} strokeWidth="2" />
      <path d="M63 60 v-4 h8 v4" fill="none" stroke={INK} strokeWidth="2" />
      <g className="m-skate"><Running x={40} y={66} s={0.8} /><Kitty x={53} y={56} s={0.54} eyes="happy" mouth="smile" /></g>
      <Arm from={[48, 66]} to={[60, 62]} bend={0.1} s={0.75} />
    </Scene>
  ),

  sleepy_brain: () => (
    <Scene k="sleepy_brain" bg="night" ground="floor">
      <path d="M24 74 L50 70 L76 74 L76 82 L50 78 L24 82 Z" fill={WHITE} stroke={INK} strokeWidth="1.8" />
      <g className="m-breathe"><Kitty x={50} y={64} s={0.62} eyes="closed" mouth="w" /></g>
      <g fill="#fff" fontFamily={FONT} fontWeight="700"><text className="m-zz" x="66" y="44" fontSize="10">z</text><text className="m-zz z2" x="74" y="34" fontSize="8">z</text></g>
    </Scene>
  ),

  regular: () => (
    <Scene k="regular" bg="mint">
      <rect x="50" y="30" width="32" height="22" rx="3" fill={WHITE} stroke={INK} strokeWidth="1.8" transform="rotate(6 66 41)" />
      <g transform="rotate(6 66 41)" fill={SAKURA} stroke={INK} strokeWidth=".8">
        {[0, 1, 2, 3, 4].map(i => <circle key={i} className="m-pop" style={{ animationDelay: `${i * 0.2}s` }} cx={55 + i * 5.6} cy="41" r="2.2" />)}
      </g>
      <Sitting x={36} y={74} s={0.85} />
      <Arm from={[42, 68]} to={[52, 54]} bend={0.2} s={0.8} />
      <Kitty x={35} y={55} s={0.62} eyes="happy" mouth="smile" />
    </Scene>
  ),

  habit_cat: () => (
    <Scene k="habit_cat" bg="sky">
      <circle cx="50" cy="52" r="30" fill={WHITE} stroke={INK} strokeWidth="2.4" />
      {[...Array(12)].map((_, i) => <path key={i} d="M50 25 v4" stroke={INK} strokeWidth="1.6" transform={`rotate(${i * 30} 50 52)`} />)}
      <path className="m-hand" style={{ transformOrigin: '50% 100%' }} d="M50 52 V30" stroke={RED} strokeWidth="1.6" strokeLinecap="round" />
      <Kitty x={50} y={58} s={0.56} eyes="happy" mouth="smile" />
    </Scene>
  ),

  first_anniversary: () => (
    <Scene k="first_anniversary" bg="blossom">
      <g className="m-sway" style={{ transformOrigin: '50% 100%' }}>
        <path d="M70 66 V44" stroke={INK} strokeWidth="1.2" />
        <path d="M66 22 h8 v20 h-3 v-14 l-5 3 z" fill={GOLD} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      </g>
      <Sitting x={40} y={74} s={0.88} />
      <Arm from={[46, 68]} to={[66, 64]} bend={0.1} s={0.8} />
      <Kitty x={39} y={55} s={0.64} eyes="happy" mouth="smile"><PartyHat color={SKY} /></Kitty>
      <Spark x={22} y={34} s={0.45} />
    </Scene>
  ),

  // ── the legend ──
  maneki_legend: () => (
    <Scene k="maneki_legend" bg="gold" extra={
      <g className="m-raysin" fill="#fff" opacity=".6">{[...Array(16)].map((_, i) => <path key={i} d="M50 50 L47 6 L53 6 Z" transform={`rotate(${i * 22.5} 50 50)`} />)}</g>
    }>
      <Sitting x={50} y={74} s={1.05} fur={GOLD} />
      <path d="M41 64 q9 6 18 0" fill="none" stroke={RED} strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="69" r="4.5" fill="#fff6c9" stroke={INK} strokeWidth="1.6" />
      <g className="m-wave" style={{ transformOrigin: '30% 100%' }}>
        <path d="M62 64 C66 56 68 46 66 40" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        <path d="M62 64 C66 56 68 46 66 40" fill="none" stroke={GOLD} strokeWidth="5.5" strokeLinecap="round" />
        <Paw x={66} y={38} s={0.6} fill={GOLD} />
      </g>
      <Kitty x={48} y={49} s={0.72} fur={GOLD} eyes="happy" mouth="smile">
        <path d="M-12 -16 L-12 -27 L-6 -21 L0 -30 L6 -21 L12 -27 L12 -16 Z" fill="#ff8fb5" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      </Kitty>
      {[[24, 78], [32, 84], [76, 80]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="5" ry="3.4" fill="#fff6c9" stroke={INK} strokeWidth="1.3" />)}
      <Spark x={24} y={30} s={0.55} /><Spark x={78} y={26} s={0.5} delay={0.5} fill="#fff" /><Spark x={82} y={60} s={0.4} delay={1} />
    </Scene>
  ),
}
