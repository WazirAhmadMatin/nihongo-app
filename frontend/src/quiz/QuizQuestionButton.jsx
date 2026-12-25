// One answer option: a chunky button that turns green or red.
// segs: the text with furigana (grammar options).
// state: idle | correct | wrong | reveal | tried (wrong earlier, in "try again" mode)
import Icon from '../Icon'
import Jp from '../grammar/Jp'
import { useAnswerLight } from '../fx/spark'
import '../fx/fx.css'
const MARK = { correct: 'check', reveal: 'check', wrong: 'x', tried: 'x' }

export default function QuizQuestionButton({ text, state = 'idle', onClick, disabled, jp, fa, roma, segs }) {
  const { ref, touch } = useAnswerLight(state)
  return (
    <button ref={ref} className={`choice ${jp ? 'jp-choice' : ''} ${fa ? 'fa-choice' : ''}`} data-state={state}
      onClick={e => { touch(e); onClick(text) }} disabled={disabled}>
      <span className="row-main" dir={fa ? 'rtl' : undefined} lang={fa ? 'fa' : undefined}>{segs ? <Jp segs={segs} /> : text}{roma && <span className="roma">{roma}</span>}</span>
      {MARK[state] && <span className="mark" role="img" aria-label={state === 'tried' || state === 'wrong' ? 'wrong' : 'correct'}><Icon name={MARK[state]} size={16} stroke={3} /></span>}
    </button>
  )
}
