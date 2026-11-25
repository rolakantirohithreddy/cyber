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
    console.error('[KRONOS RouteErrorBoundary]', this.props.sectionName || 'Page', error, info.componentStack)
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const message = this.state.error?.message || 'An unexpected rendering failure occurred.'

    return (
      <div className="p-6 max-w-2xl mx-auto my-8">
        <Card className="p-6 border-crimson-threat/40 bg-canvas-secondary space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-crimson-threat/15 text-crimson-threat shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase tracking-wider text-crimson-threat">
                {this.props.sectionName ? `${this.props.sectionName} Recovery` : 'Module Recovery Boundary'}
              </p>
              <h2 className="font-display text-lg font-bold text-text-primary">
                This view encountered a runtime error
              </h2>
              <p className="text-xs text-text-secondary leading-relaxed">
                The rest of the KRONOS workstation remains active. You can retry loading this module or return to Command Center.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-canvas-primary border border-border-subtle font-mono text-xs text-crimson-threat break-all">
            {message}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="primary" size="sm" onClick={this.handleRetry} className="gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" />
              Retry Module
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                this.setState({ hasError: false, error: null })
                window.location.assign('/app')
              }}
              className="gap-1.5"
            >
              <Home className="w-3.5 h-3.5" />
              Command Center
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => window.location.reload()}
              className="gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload App
            </Button>
          </div>
        </Card>
      </div>
    )
  }
}
