import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TUTORIALS } from '../../shared/tutorials.js'
import { api } from '../api'
import { useApp } from './AppContext'

const TutorialContext = createContext(null)

export function TutorialProvider({ children }) {
  const { state, refresh } = useApp()
  const navigate = useNavigate()
  const [active, setActive] = useState(null)
  const progress = state?.tutorials ?? []

  const saveProgress = useCallback(
    async (tutorialId, step, status) => {
      try {
        await api(`/tutorials/${tutorialId}`, { method: 'PUT', body: { step, status } })
      } catch (err) {
        console.warn('Could not save tutorial progress', err)
      }
    },
    [],
  )

  const start = useCallback(
    (tutorialId, stepIndex = 0) => {
      const tutorial = TUTORIALS.find((t) => t.id === Number(tutorialId))
      if (!tutorial) return
      const index = Math.max(0, Math.min(stepIndex, tutorial.steps.length - 1))
      setActive({ tutorialId: tutorial.id, index })
      navigate(tutorial.steps[index].route)
      saveProgress(tutorial.id, index, 'in_progress')
    },
    [navigate, saveProgress],
  )

  const resume = useCallback(
    (tutorialId) => {
      const saved = progress.find((p) => p.tutorialId === Number(tutorialId))
      start(tutorialId, saved?.currentStep ?? 0)
    },
    [progress, start],
  )

  const goTo = useCallback(
    (index) => {
      setActive((current) => {
        if (!current) return current
        const tutorial = TUTORIALS.find((t) => t.id === current.tutorialId)
        const next = Math.max(0, Math.min(index, tutorial.steps.length - 1))
        navigate(tutorial.steps[next].route)
        saveProgress(tutorial.id, next, 'in_progress')
        return { ...current, index: next }
      })
    },
    [navigate, saveProgress],
  )

  const close = useCallback(() => {
    setActive((current) => {
      if (current) saveProgress(current.tutorialId, current.index, 'in_progress')
      return null
    })
  }, [saveProgress])

  const finish = useCallback(async () => {
    const current = active
    setActive(null)
    if (!current) return
    await saveProgress(current.tutorialId, TUTORIALS.find((t) => t.id === current.tutorialId).steps.length, 'completed')
    try {
      await refresh()
    } catch (err) {
      console.warn('Could not refresh tutorial progress', err)
    }
  }, [active, refresh, saveProgress])

  const value = useMemo(() => {
    const tutorial = active ? TUTORIALS.find((t) => t.id === active.tutorialId) : null
    return {
      tutorials: TUTORIALS,
      progress,
      active,
      tutorial,
      step: tutorial ? tutorial.steps[active.index] : null,
      start,
      resume,
      goTo,
      close,
      finish,
    }
  }, [progress, active, start, resume, goTo, close, finish])

  return <TutorialContext.Provider value={value}>{children}</TutorialContext.Provider>
}

export function useTutorial() {
  const ctx = useContext(TutorialContext)
  if (!ctx) throw new Error('useTutorial must be used inside TutorialProvider')
  return ctx
}
