import React, { useState } from 'react'
import { Box, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import InstrumentsTable from '../components/InstrumentsTable'

const InstrumentsPage: React.FC = () => {
  const [country, setCountry] = useState<'US' | 'IN'>('US')

  return (
    <Box sx={{ width: '100%' }}>
      <Typography variant="h4" fontWeight="bold" sx={{ mb: 3 }}>
        Instruments
      </Typography>
      
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        Search and browse US instruments from Massive or Indian instruments from Angel One.
      </Typography>

      <ToggleButtonGroup
        exclusive
        value={country}
        onChange={(_event, value: 'US' | 'IN' | null) => {
          if (value) setCountry(value)
        }}
        aria-label="Instrument market"
        sx={{ mb: 3 }}
      >
        <ToggleButton value="US">US · Massive</ToggleButton>
        <ToggleButton value="IN">India · Angel One</ToggleButton>
      </ToggleButtonGroup>

      <InstrumentsTable key={country} country={country} />
    </Box>
  )
}

export default InstrumentsPage
