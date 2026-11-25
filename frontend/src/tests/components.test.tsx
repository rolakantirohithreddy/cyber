import React from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DivergingShapChart } from '@/features/incidents/DivergingShapChart'
import { ConfusionMatrixChart } from '@/features/replay/ConfusionMatrixChart'

describe('Component Unit Tests', () => {
  it('renders DivergingShapChart with positive and negative feature contributions', () => {
    const mockFeatures = [
      { feature: 'flow_pkts_s', value: 1450.2, contribution: 0.3842 },
      { feature: 'flow_duration', value: 0.12, contribution: -0.152 },
    ]

    render(<DivergingShapChart features={mockFeatures} baseValue={0.5} />)

    expect(screen.getByText('flow_pkts_s')).toBeInTheDocument()
    expect(screen.getByText('flow_duration')).toBeInTheDocument()
    expect(screen.getByText('+0.3842')).toBeInTheDocument()
    expect(screen.getByText('-0.1520')).toBeInTheDocument()
  })

  it('renders ConfusionMatrixChart and computes derived metrics', () => {
    const mockMatrix = {
      true_positive: 950,
      false_positive: 10,
      true_negative: 1480,
      false_negative: 12,
    }

    render(<ConfusionMatrixChart matrix={mockMatrix} />)

    expect(screen.getByText('TRUE POSITIVE (TP)')).toBeInTheDocument()
    expect(screen.getByText('950')).toBeInTheDocument()
    expect(screen.getByText('FALSE POSITIVE (FP)')).toBeInTheDocument()
    expect(screen.getByText('10')).toBeInTheDocument()
    expect(screen.getByText('ACCURACY')).toBeInTheDocument()
    expect(screen.getByText('PRECISION')).toBeInTheDocument()
  })
})