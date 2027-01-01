import React, { useState } from 'react'
import { 
  Box, 
  Typography, 
  AppBar, 
  Toolbar,
  CssBaseline,
  IconButton,
  Tooltip
} from '@mui/material'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import { BrowserRouter as Router, Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { Brightness4, Brightness7 } from '@mui/icons-material'
import Sidebar from './components/Sidebar'
import LandingPage from './pages/LandingPage'
import DashboardPage from './pages/DashboardPage'
import InstrumentsPage from './pages/InstrumentsPage'
import OIMonitorPage from './pages/OIMonitorPage'
import OHLCViewer from './pages/OHLCViewer'

const lightTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#0ea5e9',
    },
    secondary: {
      main: '#10b981',
    },
    background: {
      default: '#f8fafc',
      paper: '#ffffff',
    },
  },
})

const darkTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#0ea5e9',
    },
    secondary: {
      main: '#10b981',
    },
    background: {
      default: '#0f172a',
      paper: '#1e293b',
    },
  },
})

// Navigation wrapper component
const AppContent: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const isHomePage = location.pathname === '/'

  // Map URL paths to active tabs
  const getActiveTabFromPath = (path: string): string => {
    if (path === '/') return 'home'
    if (path.startsWith('/nse-ab-backtester')) return 'nse-ab-backtester'
    if (path.startsWith('/instruments')) return 'instruments'
    if (path.startsWith('/oi-monitor')) return 'oi-monitor'
    if (path.startsWith('/ohlc-viewer')) return 'ohlc-viewer'
    return 'home'
  }

  const [activeTab, setActiveTab] = useState<string>(getActiveTabFromPath(location.pathname))

  // Update active tab when location changes
  React.useEffect(() => {
    setActiveTab(getActiveTabFromPath(location.pathname))
  }, [location.pathname])

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId)
    // Navigate to corresponding URL
    switch (tabId) {
      case 'home':
        navigate('/')
        break
      case 'nse-ab-backtester':
        navigate('/nse-ab-backtester')
        break
      case 'instruments':
        navigate('/instruments')
        break
      case 'oi-monitor':
        navigate('/oi-monitor')
        break
      case 'ohlc-viewer':
        navigate('/ohlc-viewer')
        break
      default:
        navigate('/')
    }
  }

  return (
    <ThemeProvider theme={isDarkMode ? darkTheme : lightTheme}>
      <CssBaseline />
      <Box sx={{ display: 'flex', height: '100vh', bgcolor: 'background.default' }}>
        <Sidebar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(collapsed => !collapsed)}
        />

      <Box
        component="main"
        sx={{ flexGrow: 1, overflow: 'auto', p: 3 }}
      >
        <AppBar
          position="static"
          elevation={0}
          sx={{ bgcolor: 'transparent', mb: isHomePage ? 3 : 1 }}
        >
          <Toolbar
            sx={{
              px: 0,
              minHeight: isHomePage ? undefined : '40px !important',
            }}
          >
            {isHomePage && (
              <Typography variant="h4" component="h1" fontWeight="bold" color="text.primary">
                Alpha Dashboard
              </Typography>
            )}
            <Box sx={{ flexGrow: 1 }} />
            <Tooltip title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}>
              <IconButton onClick={() => setIsDarkMode(!isDarkMode)} color="inherit">
                {isDarkMode ? <Brightness7 /> : <Brightness4 />}
              </IconButton>
            </Tooltip>
          </Toolbar>
        </AppBar>

        {isHomePage && (
          <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 4 }}>
            QuantQuill Strategy Execution Platform
          </Typography>
        )}

        {/* Route-based content */}
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/nse-ab-backtester" element={<DashboardPage />} />
          <Route path="/instruments" element={<InstrumentsPage />} />
          <Route path="/oi-monitor" element={<OIMonitorPage />} />
          <Route path="/ohlc-viewer" element={<OHLCViewer />} />
        </Routes>
      </Box>
    </Box>
    </ThemeProvider>
  )
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  )
}

export default App
