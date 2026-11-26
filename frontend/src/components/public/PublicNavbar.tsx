import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Menu, Moon, Sun, X, ArrowRight, UserCheck, LogOut } from 'lucide-react'
import { KronosLogo } from '@/assets/brand/KronosLogo'
import { Button } from '@/components/ui/Button'
import { useThemeStore } from '@/stores/themeStore'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/utils/cn'

const NAV_ITEMS = [
  { id: 'platform', label: 'Platform', href: '#platform' },
  { id: 'how-it-works', label: 'How It Works', href: '#how-it-works' },
  { id: 'technology', label: 'Technology', href: '#technology' },
  { id: 'research', label: 'Research', href: '#research' },
]

export const PublicNavbar: React.FC = () => {
  const navigate = useNavigate()
  const { resolvedTheme, toggleTheme } = useThemeStore()
  const { token, user, logout } = useAuthStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!mobileOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileOpen])

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    const target = document.querySelector(href)
    if (target) {
      e.preventDefault()
      setMobileOpen(false)
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 transition-all duration-200 border-b',
          scrolled
            ? 'bg-canvas-primary/90 backdrop-blur-md border-border-subtle shadow-sm'
            : 'bg-canvas/85 backdrop-blur-md border-transparent'
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <Link
            to="/"
            className="shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 rounded-xl"
            aria-label="KRONOS PRISM home"
          >
            <KronosLogo symbolSize={32} showSubtitle />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1 bg-canvas-primary/80 border border-border-subtle px-2 py-1.5 rounded-full shadow-sm"
          >
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => scrollToSection(e, item.href)}
                className="px-4 py-1.5 text-sm font-medium text-text-secondary hover:text-text-primary rounded-full hover:bg-canvas-secondary transition-colors whitespace-nowrap"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl border border-border-subtle bg-canvas-primary hover:bg-canvas-secondary text-text-secondary hover:text-text-primary transition-colors"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'PRISM Light' : 'PRISM Dark'} theme`}
              title={`Switch to ${resolvedTheme === 'dark' ? 'PRISM Light' : 'PRISM Dark'} theme`}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-prism-peach" />
              ) : (
                <Moon className="w-4 h-4 text-violet-intelligence" />
              )}
            </button>

            {token && user ? (
              <>
                <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-canvas-primary border border-border-subtle text-xs text-text-secondary">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-signal" />
                  <span className="max-w-[140px] truncate font-medium text-text-primary">{user.email}</span>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => navigate('/app')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Launch Console
                </Button>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="p-2 rounded-xl border border-border-subtle bg-canvas-primary hover:text-crimson-threat text-text-secondary transition-colors"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-semibold text-text-primary hover:text-violet-intelligence transition-colors whitespace-nowrap"
                >
                  Sign In
                </Link>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => navigate('/register')}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Create Account
                </Button>
              </>
            )}
          </div>

          <div className="flex lg:hidden items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl border border-border-subtle bg-canvas-primary text-text-secondary"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'PRISM Light' : 'PRISM Dark'} theme`}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-prism-peach" />
              ) : (
                <Moon className="w-4 h-4 text-violet-intelligence" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-controls="public-mobile-drawer"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="p-2.5 rounded-xl border border-border-subtle bg-canvas-primary text-text-primary"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#191923]/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            id="public-mobile-drawer"
            className="fixed inset-y-0 right-0 w-72 max-w-[85vw] bg-canvas-primary border-l border-border-subtle p-6 flex flex-col justify-between shadow-2xl overflow-y-auto"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <KronosLogo symbolSize={28} />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-xl hover:bg-canvas-secondary text-text-secondary"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
                {NAV_ITEMS.map((item) => (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={(e) => scrollToSection(e, item.href)}
                    className="px-4 py-3 rounded-xl text-sm font-semibold text-text-primary hover:bg-canvas-secondary transition-colors"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
            </div>

            <div className="space-y-3 pt-6 border-t border-border-subtle">
              {token && user ? (
                <>
                  <p className="text-xs text-text-secondary truncate px-1">{user.email}</p>
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() => {
                      setMobileOpen(false)
                      navigate('/app')
                    }}
                  >
                    Launch Console
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => {
                      setMobileOpen(false)
                      navigate('/login')
                    }}
                  >
                    Sign In
                  </Button>
                  <Button
                    variant="primary"
                    className="w-full"
                    onClick={() => {
                      setMobileOpen(false)
                      navigate('/register')
                    }}
                  >
                    Create Account
                  </Button>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  )
}
