/** Police station: a three-question road and city safety quiz. */
import { useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { Icon } from '../icons'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Btn, RewardNote } from './kit'
import { SAFETY_QUIZ } from './data'

export function QuizActivity({ place }: { place: PlaceDef }) {
  const [n, setN] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const [score, setScore] = useState(0)
  const [got, setGot] = useState<Reward | null>(null)
  const done = n >= SAFETY_QUIZ.length
  const q = SAFETY_QUIZ[Math.min(n, SAFETY_QUIZ.length - 1)]

  const answer = (i: number) => {
    if (chosen !== null) return
    setChosen(i)
    if (i === q.answer) setScore((s) => s + 1)
  }
  const next = () => {
    const last = n + 1 >= SAFETY_QUIZ.length
    setN(n + 1)
    setChosen(null)
    if (last) setGot(reward(`quiz:${place.id}`, { functional: 1, social: 1 }))
  }
  const restart = () => {
    setN(0)
    setChosen(null)
    setScore(0)
    setGot(null)
  }

  return (
    <div data-activity="quiz">
      <ActivityTitle icon="shield" title="Road-smart quiz" sub="Three questions from the traffic desk." color={place.color} />
      {!done ? (
        <div key={n} className="anim-fade-up">
          <div className="flex items-center justify-between font-mono text-[10.5px] font-bold tracking-[0.2em] text-cream/45">
            <span>
              QUESTION {n + 1} OF {SAFETY_QUIZ.length}
            </span>
            <span>SCORE {score}</span>
          </div>
          <div className="mt-1.5 font-display text-[18px] leading-snug font-bold">{q.q}</div>
          <div className="mt-3 space-y-2">
            {q.options.map((o, i) => {
              const right = chosen !== null && i === q.answer
              const wrong = chosen === i && i !== q.answer
              return (
                <button
                  key={o}
                  type="button"
                  onClick={() => answer(i)}
                  disabled={chosen !== null}
                  data-quiz-option={i}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-[14px] transition-colors ${
                    right ? 'border-good/50 bg-good/15' : wrong ? 'border-bad/50 bg-bad/15' : 'border-cream/12 bg-cream/[0.04] hover:border-cream/30'
                  } disabled:cursor-default`}
                >
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-[11px] font-bold ${right ? 'bg-good text-ink' : wrong ? 'bg-bad text-ink' : 'border border-cream/20'}`}>
                    {right ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} /> : wrong ? '×' : String.fromCharCode(65 + i)}
                  </span>
                  {o}
                </button>
              )
            })}
          </div>
          {chosen !== null && (
            <div className="anim-fade-up mt-3">
              <div className={`text-[13px] leading-snug ${chosen === q.answer ? 'text-good' : 'text-peach'}`}>
                {chosen === q.answer ? 'Correct. ' : 'Not quite. '}
                <span className="text-cream/70">{q.why}</span>
              </div>
              <Btn onClick={next} className="mt-3" data-quiz-next>
                {n + 1 >= SAFETY_QUIZ.length ? 'See my score' : 'Next question'}
              </Btn>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center py-2 text-center" data-quiz-done>
          <div className="grid h-20 w-20 place-items-center rounded-full border-4 border-gold text-gold" style={{ animation: 'stamp 0.5s cubic-bezier(0.2,1.2,0.4,1) both' }}>
            <span className="font-mono text-[22px] font-bold">
              {score}/{SAFETY_QUIZ.length}
            </span>
          </div>
          <div className="mt-3 font-display text-[18px] font-bold">{score === SAFETY_QUIZ.length ? 'Road-smart. Officer approves.' : score >= 2 ? 'Nearly there.' : 'Worth another try.'}</div>
          <RewardNote reward={got} />
          <Btn kind="ghost" onClick={restart} className="mt-3">
            Try again
          </Btn>
        </div>
      )}
    </div>
  )
}
