// A button that squashes when pressed and springs back (Motion). Same props as <button>.
import { m } from 'motion/react'

export const SPRING = { type: 'spring', stiffness: 520, damping: 30, mass: 0.7 }
const press = { scale: 0.97, y: 3 }

export default function Press({ children, className = 'btn', ...props }) {
  return (
    <m.button className={`${className} press`} whileTap={props.disabled ? undefined : press} transition={SPRING} {...props}>
      {children}
    </m.button>
  )
}
