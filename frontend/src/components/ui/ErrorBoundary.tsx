import React from 'react'
import { AlertTriangle, Home, RefreshCw, RotateCcw } from 'lucide-react'
import { Button } from './Button'
import { Card } from './Card'

interface RouteErrorBoundaryProps {
  children: React.ReactNode
  sectionName?: string
}

interface RouteErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

export class RouteErrorBoundary extends React.Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  constructor(props: RouteErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[KRONOS PRISM RouteErrorBoundary]', this.props.sectionName || 'Page', error, info.componentStack)
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const message = this.state.error?.message || 'An unexpected rendering issue occurred.'

    return (
      <div className="p-6 max-w-2xl mx-auto my-8">
        <Card className="p-6 sm:p-8 border-crimson-threat/35 space-y-5">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-crimson-threat/12 text-crimson-threat shrink-0 border border-crimson-threat/25">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-crimson-threat">
                {this.props.sectionName ? `${this.props.sectionName} Recovery` : 'Module Recovery'}
              </p>
              <h2 className="font-display text-lg sm:text-xl font-bold text-text-primary">
                This view ran into a problem
              </h2>
              <p className="text-sm text-text-secondary leading-relaxed">
                The rest of KRONOS PRISM is still running normally. Retry this screen or return to the Overview dashboard.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-canvas-secondary border border-border-subtle font-mono text-xs text-crimson-threat break-all">
            {message}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              variant="primary"
              size="sm"
              onClick={this.handleRetry}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Retry View
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                this.setState({ hasError: false, error: null })
                window.location.assign('/app')
              }}
              leftIcon={<Home className="w-3.5 h-3.5" />}
            >
              Back to Overview
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => window.location.reload()}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Reload App
            </Button>
          </div>
        </Card>
      </div>
    )
  }
}
