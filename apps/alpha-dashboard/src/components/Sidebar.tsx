import React from 'react'
import {
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Box,
  Divider,
  IconButton,
  Tooltip,
} from '@mui/material'
import {
  Home as HomeIcon,
  TrendingUp as BacktesterIcon,
  Help as HelpIcon,
  TableChart as TableIcon,
  Assessment as OIIcon,
  ShowChart as OHLCIcon,
  ChevronLeft,
  ChevronRight,
} from '@mui/icons-material'
import type { SidebarProps } from '../types'

const menuItems = [
  { id: 'home', label: 'Home', icon: HomeIcon },
  { id: 'nse-ab-backtester', label: 'NSE AB Backtester', icon: BacktesterIcon },
  { id: 'instruments', label: 'Instruments', icon: TableIcon },
  { id: 'oi-monitor', label: 'OI Monitor', icon: OIIcon },
  { id: 'ohlc-viewer', label: 'OHLC Viewer', icon: OHLCIcon },
]

const drawerWidth = 240
const collapsedDrawerWidth = 72

const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, collapsed, onToggle }) => {
  const width = collapsed ? collapsedDrawerWidth : drawerWidth

  return (
    <Drawer
      variant="permanent"
      sx={{
        width,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        transition: theme => theme.transitions.create('width'),
        '& .MuiDrawer-paper': {
          width,
          boxSizing: 'border-box',
          bgcolor: 'background.paper',
          overflowX: 'hidden',
          transition: theme => theme.transitions.create('width'),
        },
      }}
    >
      <Box
        sx={{
          minHeight: 88,
          px: collapsed ? 1 : 2,
          py: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        {!collapsed && (
          <Box>
            <Typography variant="h6" fontWeight="bold" color="primary.main">
              Alpha Dashboard
            </Typography>
            <Typography variant="caption" color="text.secondary">
              v1.0.0
            </Typography>
          </Box>
        )}
        <Tooltip title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          <IconButton
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            size="small"
          >
            {collapsed ? <ChevronRight /> : <ChevronLeft />}
          </IconButton>
        </Tooltip>
      </Box>

      <List sx={{ flexGrow: 1, pt: 2 }}>
        {menuItems.map((item) => {
          const Icon = item.icon
          return (
            <Tooltip key={item.id} title={collapsed ? item.label : ''} placement="right">
              <ListItem disablePadding>
                <ListItemButton
                  selected={activeTab === item.id}
                  onClick={() => setActiveTab(item.id)}
                  sx={{
                    mx: collapsed ? 1 : 2,
                    borderRadius: 2,
                    justifyContent: collapsed ? 'center' : 'initial',
                    px: collapsed ? 1 : 2,
                    '&.Mui-selected': {
                      bgcolor: 'primary.main',
                      color: 'white',
                      '&:hover': {
                        bgcolor: 'primary.dark',
                      },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      color: activeTab === item.id ? 'white' : 'inherit',
                      minWidth: collapsed ? 0 : 40,
                      justifyContent: 'center',
                    }}
                  >
                    <Icon />
                  </ListItemIcon>
                  {!collapsed && <ListItemText primary={item.label} />}
                </ListItemButton>
              </ListItem>
            </Tooltip>
          )
        })}
      </List>

      <Divider />

      <Box sx={{ p: collapsed ? 1 : 2 }}>
        <Tooltip title={collapsed ? 'Help & Support' : ''} placement="right">
          <ListItem disablePadding>
            <ListItemButton sx={{ borderRadius: 2, justifyContent: collapsed ? 'center' : 'initial' }}>
              <ListItemIcon sx={{ minWidth: collapsed ? 0 : 40, justifyContent: 'center' }}>
                <HelpIcon />
              </ListItemIcon>
              {!collapsed && (
                <ListItemText
                  primary="Help & Support"
                  primaryTypographyProps={{ variant: 'body2' }}
                />
              )}
            </ListItemButton>
          </ListItem>
        </Tooltip>
      </Box>
    </Drawer>
  )
}

export default Sidebar
