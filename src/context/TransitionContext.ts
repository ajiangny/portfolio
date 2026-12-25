/**
 * TransitionContext.ts — Page Transition Context + Hook
 *
 * Holds the ripple navigation state shared across the app.
 * The provider component lives in TransitionProvider.tsx (kept separate
 * so this file only exports non-components — required for Fast Refresh).
 *
 * Consumers call `useTransitionContext()` for `navigate(href, options, color,
 * origin)`; the rest is between the provider and PageTransition.
 */
import { createContext, useContext } from 'react'
import type { NavigateFn } from '../config/sections'

export const COVER_S = 1.0   // the ripple spreading over the page
export const REVEAL_S = 1.2  // the second one opening it again

export type TransitionPhase = 'idle' | 'cover' | 'reveal'

export interface TransitionContextValue {
  navigate: NavigateFn
  phase: TransitionPhase
  color: string
  origin: { x: number; y: number }
  onCovered: () => void
  onRevealed: () => void
}

export const TransitionContext = createContext<TransitionContextValue | null>(null)

export function useTransitionContext() {
  // The provider wraps the entire app in main.tsx, so consumers never see null.
  return useContext(TransitionContext) as TransitionContextValue
}
