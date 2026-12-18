import { create } from 'zustand'

/**
 * View-only state shared by the home overlay (HomeScreen) and the 3D interior (HomeInterior):
 * which card the player is hovering (the founder drifts to that spot) and the lights-out beat before sleep().
 */
export const useHomeView = create<{
  preview: string | null
  sleeping: boolean
  setPreview: (id: string | null) => void
  setSleeping: (v: boolean) => void
}>((set) => ({
  preview: null,
  sleeping: false,
  setPreview: (preview) => set({ preview }),
  setSleeping: (sleeping) => set({ sleeping }),
}))
