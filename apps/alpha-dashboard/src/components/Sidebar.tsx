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
  Divider
} from '@mui/material'
import {
  Home as HomeIcon,
  TrendingUp as BacktesterIcon,
  Help as HelpIcon,
  TableChart as TableIcon,
  Assessment as OIIcon,
  ShowChart as OHLCIcon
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

const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab }) => {
  return (
    <Drawer
      variant="permanent"
      sx={{
        width: drawerWidth,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width: drawerWidth,
          boxSizing: 'border-box',
          bgcolor: 'background.paper',
        },
      }}
    >
      <Box sx={{ p: 3, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" fontWeight="bold" color="primary.main">
          Alpha Dashboard
        </Typography>
        <Typography variant="caption" color="text.secondary">
          v1.0.0
        </Typography>
      </Box>

      <List sx={{ flexGrow: 1, pt: 2 }}>
        {menuItems.map((item) => {
          const Icon = item.icon
          return (
            <ListItem key={item.id} disablePadding>
              <ListItemButton
                selected={activeTab === item.id}
                onClick={() => setActiveTab(item.id)}
                sx={{
                  mx: 2,
                  borderRadius: 2,
                  '&.Mui-selected': {
                    bgcolor: 'primary.main',
                    color: 'white',
                    '&:hover': {
                      bgcolor: 'primary.dark',
                    },
                  },
                }}
              >
                <ListItemIcon sx={{ color: activeTab === item.id ? 'white' : 'inherit' }}>
                  <Icon />
                </ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            </ListItem>
          )
        })}
      </List>

      <Divider />

      <Box sx={{ p: 2 }}>
        <ListItem disablePadding>
          <ListItemButton sx={{ borderRadius: 2 }}>
            <ListItemIcon>
              <HelpIcon />
            </ListItemIcon>
            <ListItemText 
              primary="Help & Support" 
              primaryTypographyProps={{ variant: 'body2' }}
            />
          </ListItemButton>
        </ListItem>
      </Box>
    </Drawer>
  )
}

export default Sidebar
