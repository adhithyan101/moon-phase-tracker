import React, { useState, useEffect } from 'react';
import { Calendar, Moon, Clock, Eye, MapPin, Navigation, Timer, Settings } from 'lucide-react';
import { format, addDays, differenceInDays, differenceInHours, differenceInMinutes, differenceInSeconds } from 'date-fns';

interface MoonPhase {
  date: Date;
  phase: number; // 0-1, where 0 and 1 are new moon, 0.5 is full moon
  phaseName: string;
  illumination: number;
  angle: number;
  moonrise?: string;
  moonset?: string;
}

interface Location {
  latitude: number;
  longitude: number;
  city?: string;
  country?: string;
}

interface CountdownTime {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function App() {
  const [currentPhase, setCurrentPhase] = useState<MoonPhase | null>(null);
  const [weeklyForecast, setWeeklyForecast] = useState<MoonPhase[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [location, setLocation] = useState<Location | null>(null);
  const [locationError, setLocationError] = useState<string>('');
  const [manualLocation, setManualLocation] = useState({ lat: '', lng: '', city: '' });
  const [showLocationSettings, setShowLocationSettings] = useState(false);
  const [nextFullMoon, setNextFullMoon] = useState<Date | null>(null);
  const [countdown, setCountdown] = useState<CountdownTime>({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  // Calculate moon phase using astronomical formulas
  const calculateMoonPhase = (date: Date): MoonPhase => {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();

    // Julian day calculation
    let jd = 367 * year - Math.floor(7 * (year + Math.floor((month + 9) / 12)) / 4) + 
             Math.floor(275 * month / 9) + day + 1721013.5;

    // Moon's age in days since new moon
    const moonAge = (jd - 2451550.1) / 29.530588853;
    const normalizedAge = moonAge - Math.floor(moonAge);

    // Convert to 0-1 scale
    const phase = normalizedAge;
    
    // Calculate illumination percentage
    const illumination = Math.round((1 - Math.cos(normalizedAge * 2 * Math.PI)) * 50);

    // Determine phase name
    let phaseName: string;
    if (phase < 0.03125 || phase > 0.96875) {
      phaseName = 'New Moon';
    } else if (phase < 0.21875) {
      phaseName = 'Waxing Crescent';
    } else if (phase < 0.28125) {
      phaseName = 'First Quarter';
    } else if (phase < 0.46875) {
      phaseName = 'Waxing Gibbous';
    } else if (phase < 0.53125) {
      phaseName = 'Full Moon';
    } else if (phase < 0.71875) {
      phaseName = 'Waning Gibbous';
    } else if (phase < 0.78125) {
      phaseName = 'Last Quarter';
    } else {
      phaseName = 'Waning Crescent';
    }

    return {
      date: new Date(date),
      phase,
      phaseName,
      illumination,
      angle: phase * 360
    };
  };

  // Calculate moonrise and moonset times
  const calculateMoonTimes = (date: Date, lat: number, lng: number): { moonrise: string; moonset: string } => {
    // Simplified calculation - in a real app, you'd use a more sophisticated astronomical library
    const jd = Math.floor(date.getTime() / 86400000) + 2440588;
    const moonPhase = calculateMoonPhase(date);
    
    // Approximate moonrise/moonset based on phase and location
    const baseRise = 6 + (moonPhase.phase * 24); // Rough approximation
    const baseSet = baseRise + 12;
    
    // Adjust for latitude (simplified)
    const latAdjustment = Math.sin(lat * Math.PI / 180) * 2;
    
    const moonriseHour = (baseRise + latAdjustment) % 24;
    const moonsetHour = (baseSet + latAdjustment) % 24;
    
    const formatTime = (hour: number): string => {
      const h = Math.floor(hour);
      const m = Math.floor((hour - h) * 60);
      const period = h >= 12 ? 'PM' : 'AM';
      const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h;
      return `${displayHour}:${m.toString().padStart(2, '0')} ${period}`;
    };

    return {
      moonrise: formatTime(moonriseHour),
      moonset: formatTime(moonsetHour)
    };
  };

  // Find next full moon
  const findNextFullMoon = (fromDate: Date): Date => {
    let checkDate = new Date(fromDate);
    for (let i = 0; i < 60; i++) { // Check up to 60 days ahead
      const phase = calculateMoonPhase(checkDate);
      if (phase.phaseName === 'Full Moon') {
        return checkDate;
      }
      checkDate = addDays(checkDate, 1);
    }
    return addDays(fromDate, 29); // Fallback
  };

  // Update countdown
  const updateCountdown = () => {
    if (!nextFullMoon) return;
    
    const now = new Date();
    const totalSeconds = Math.max(0, Math.floor((nextFullMoon.getTime() - now.getTime()) / 1000));
    
    const days = Math.floor(totalSeconds / (24 * 60 * 60));
    const hours = Math.floor((totalSeconds % (24 * 60 * 60)) / (60 * 60));
    const minutes = Math.floor((totalSeconds % (60 * 60)) / 60);
    const seconds = totalSeconds % 60;
    
    setCountdown({ days, hours, minutes, seconds });
  };

  // Get user's location
  const getUserLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by this browser');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        
        try {
          // Reverse geocoding to get city name
          const response = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
          );
          const data = await response.json();
          
          setLocation({
            latitude,
            longitude,
            city: data.city || data.locality || 'Unknown',
            country: data.countryName || ''
          });
          setLocationError('');
        } catch (error) {
          setLocation({ latitude, longitude });
          setLocationError('');
        }
      },
      (error) => {
        setLocationError(`Location error: ${error.message}`);
      }
    );
  };

  // Set manual location
  const setManualLocationHandler = () => {
    const lat = parseFloat(manualLocation.lat);
    const lng = parseFloat(manualLocation.lng);
    
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setLocationError('Please enter valid coordinates (Latitude: -90 to 90, Longitude: -180 to 180)');
      return;
    }
    
    setLocation({
      latitude: lat,
      longitude: lng,
      city: manualLocation.city || 'Custom Location'
    });
    setLocationError('');
    setShowLocationSettings(false);
  };

  const getMoonEmoji = (phaseName: string): string => {
    switch (phaseName) {
      case 'New Moon': return '🌑';
      case 'Waxing Crescent': return '🌒';
      case 'First Quarter': return '🌓';
      case 'Waxing Gibbous': return '🌔';
      case 'Full Moon': return '🌕';
      case 'Waning Gibbous': return '🌖';
      case 'Last Quarter': return '🌗';
      case 'Waning Crescent': return '🌘';
      default: return '🌙';
    }
  };

  const formatDate = (date: Date): string => {
    return format(date, 'EEEE, MMMM d, yyyy');
  };

  const renderMoonVisual = (phase: number, size: string = 'w-16 h-16'): JSX.Element => {
    const rotation = (phase - 0.5) * 360;
    
    return (
      <div className={`${size} relative mx-auto`}>
        <div 
          className="w-full h-full rounded-full bg-gray-600 relative overflow-hidden shadow-lg"
          style={{
            background: `linear-gradient(90deg, 
              ${phase < 0.5 ? '#f3f4f6' : '#374151'} 0%, 
              ${phase < 0.5 ? '#f3f4f6' : '#374151'} 50%, 
              ${phase < 0.5 ? '#374151' : '#f3f4f6'} 50%, 
              ${phase < 0.5 ? '#374151' : '#f3f4f6'} 100%)`,
            transform: `rotate(${rotation}deg)`
          }}
        >
          <div 
            className="absolute inset-0 rounded-full"
            style={{
              background: phase < 0.5 
                ? `radial-gradient(ellipse ${Math.abs(Math.cos(phase * Math.PI)) * 100}% 100% at ${phase < 0.25 ? '100%' : '0%'} 50%, #374151 0%, #374151 100%, transparent 100%)`
                : `radial-gradient(ellipse ${Math.abs(Math.cos(phase * Math.PI)) * 100}% 100% at ${phase > 0.75 ? '0%' : '100%'} 50%, #f3f4f6 0%, #f3f4f6 100%, transparent 100%)`
            }}
          />
        </div>
        <div className="absolute inset-0 rounded-full shadow-inner bg-gradient-to-br from-transparent via-transparent to-black/20" />
      </div>
    );
  };

  useEffect(() => {
    getUserLocation();
  }, []);

  useEffect(() => {
    const phase = calculateMoonPhase(selectedDate);
    
    if (location) {
      const moonTimes = calculateMoonTimes(selectedDate, location.latitude, location.longitude);
      phase.moonrise = moonTimes.moonrise;
      phase.moonset = moonTimes.moonset;
    }
    
    setCurrentPhase(phase);

    // Generate 7-day forecast from selected date
    const forecast: MoonPhase[] = [];
    for (let i = 0; i < 7; i++) {
      const forecastDate = addDays(selectedDate, i);
      const forecastPhase = calculateMoonPhase(forecastDate);
      
      if (location) {
        const moonTimes = calculateMoonTimes(forecastDate, location.latitude, location.longitude);
        forecastPhase.moonrise = moonTimes.moonrise;
        forecastPhase.moonset = moonTimes.moonset;
      }
      
      forecast.push(forecastPhase);
    }
    setWeeklyForecast(forecast);

    // Find next full moon
    const nextFull = findNextFullMoon(selectedDate);
    setNextFullMoon(nextFull);
  }, [selectedDate, location]);

  // Update countdown every second
  useEffect(() => {
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [nextFullMoon]);

  if (!currentPhase) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 via-blue-900 to-indigo-900 flex items-center justify-center">
        <div className="text-white text-xl">Loading lunar data...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-blue-900 to-indigo-900 text-white">
      {/* Animated background stars */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        {[...Array(50)].map((_, i) => (
          <div
            key={i}
            className="absolute w-1 h-1 bg-white rounded-full animate-pulse"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 3}s`,
              animationDuration: `${2 + Math.random() * 2}s`
            }}
          />
        ))}
      </div>

      {/* Header */}
      <header className="relative z-10 text-center py-12 px-4">
        <h1 className="text-5xl md:text-6xl font-bold mb-4 bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent">
          🌙 Moon Phase Tracker
        </h1>
        <p className="text-xl text-slate-300 max-w-2xl mx-auto">
          Stay connected to the lunar cycle with real-time updates and astronomical precision
        </p>
      </header>

      <div className="relative z-10 max-w-7xl mx-auto px-4 pb-12 space-y-8">
        {/* Location and Date Controls */}
        <section className="bg-white/5 backdrop-blur-lg rounded-2xl p-6 border border-white/10 shadow-2xl">
          <div className="grid md:grid-cols-3 gap-6">
            {/* Location */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-cyan-400 flex items-center gap-2">
                <MapPin className="w-5 h-5" />
                Location
              </h3>
              {location ? (
                <div className="text-sm">
                  <div className="font-medium">{location.city}</div>
                  <div className="text-slate-400">
                    {location.latitude.toFixed(2)}°, {location.longitude.toFixed(2)}°
                  </div>
                </div>
              ) : (
                <div className="text-sm text-slate-400">
                  {locationError || 'Detecting location...'}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  onClick={getUserLocation}
                  className="flex items-center gap-1 px-3 py-1 bg-cyan-500/20 text-cyan-400 rounded-lg text-sm hover:bg-cyan-500/30 transition-colors"
                >
                  <Navigation className="w-4 h-4" />
                  Auto
                </button>
                <button
                  onClick={() => setShowLocationSettings(!showLocationSettings)}
                  className="flex items-center gap-1 px-3 py-1 bg-slate-500/20 text-slate-400 rounded-lg text-sm hover:bg-slate-500/30 transition-colors"
                >
                  <Settings className="w-4 h-4" />
                  Manual
                </button>
              </div>
            </div>

            {/* Date Picker */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-cyan-400 flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                Date
              </h3>
              <input
                type="date"
                value={format(selectedDate, 'yyyy-MM-dd')}
                onChange={(e) => {
                  const newDate = new Date(e.target.value);
                  if (!isNaN(newDate.getTime())) {
                    setSelectedDate(newDate);
                  }
                }}
                className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                onClick={() => setSelectedDate(new Date())}
                className="w-full px-3 py-1 bg-cyan-500/20 text-cyan-400 rounded-lg text-sm hover:bg-cyan-500/30 transition-colors"
              >
                Today
              </button>
            </div>

            {/* Next Full Moon Countdown */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-cyan-400 flex items-center gap-2">
                <Timer className="w-5 h-5" />
                Next Full Moon
              </h3>
              {nextFullMoon && (
                <div className="text-center">
                  <div className="text-2xl mb-2">🌕</div>
                  <div className="text-sm text-slate-400 mb-2">
                    {format(nextFullMoon, 'MMM d, yyyy')}
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-xs">
                    <div className="bg-white/10 rounded p-1">
                      <div className="font-bold">{countdown.days}</div>
                      <div className="text-slate-400">days</div>
                    </div>
                    <div className="bg-white/10 rounded p-1">
                      <div className="font-bold">{countdown.hours}</div>
                      <div className="text-slate-400">hrs</div>
                    </div>
                    <div className="bg-white/10 rounded p-1">
                      <div className="font-bold">{countdown.minutes}</div>
                      <div className="text-slate-400">min</div>
                    </div>
                    <div className="bg-white/10 rounded p-1">
                      <div className="font-bold">{countdown.seconds}</div>
                      <div className="text-slate-400">sec</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Manual Location Settings */}
          {showLocationSettings && (
            <div className="mt-6 p-4 bg-white/5 rounded-lg border border-white/10">
              <h4 className="text-sm font-semibold text-cyan-400 mb-3">Set Custom Location</h4>
              <div className="grid md:grid-cols-3 gap-3">
                <input
                  type="number"
                  placeholder="Latitude (-90 to 90)"
                  value={manualLocation.lat}
                  onChange={(e) => setManualLocation({ ...manualLocation, lat: e.target.value })}
                  className="px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:border-cyan-400"
                />
                <input
                  type="number"
                  placeholder="Longitude (-180 to 180)"
                  value={manualLocation.lng}
                  onChange={(e) => setManualLocation({ ...manualLocation, lng: e.target.value })}
                  className="px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:border-cyan-400"
                />
                <input
                  type="text"
                  placeholder="City name (optional)"
                  value={manualLocation.city}
                  onChange={(e) => setManualLocation({ ...manualLocation, city: e.target.value })}
                  className="px-3 py-2 bg-white/10 border border-white/20 rounded text-white text-sm focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                onClick={setManualLocationHandler}
                className="mt-3 px-4 py-2 bg-cyan-500 text-white rounded-lg text-sm hover:bg-cyan-600 transition-colors"
              >
                Set Location
              </button>
            </div>
          )}
        </section>

        {/* Current Phase */}
        <section className="bg-white/5 backdrop-blur-lg rounded-2xl p-8 border border-white/10 shadow-2xl">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold text-cyan-400 mb-2 flex items-center justify-center gap-3">
              <Moon className="w-8 h-8" />
              Moon Phase for {formatDate(selectedDate)}
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-8 items-center">
            <div className="text-center">
              <div className="mb-6">
                {renderMoonVisual(currentPhase.phase, 'w-32 h-32 md:w-40 md:h-40')}
              </div>
              <div className="text-6xl mb-4">{getMoonEmoji(currentPhase.phaseName)}</div>
              <h3 className="text-2xl font-bold text-cyan-400 mb-2">
                {currentPhase.phaseName}
              </h3>
            </div>

            <div className="space-y-6">
              <div className="flex items-center gap-4 p-4 bg-white/5 rounded-lg">
                <Eye className="w-6 h-6 text-cyan-400" />
                <div>
                  <div className="text-sm text-slate-400">Illumination</div>
                  <div className="text-xl font-semibold">{currentPhase.illumination}%</div>
                </div>
              </div>

              <div className="flex items-center gap-4 p-4 bg-white/5 rounded-lg">
                <Clock className="w-6 h-6 text-cyan-400" />
                <div>
                  <div className="text-sm text-slate-400">Phase Angle</div>
                  <div className="text-xl font-semibold">{Math.round(currentPhase.angle)}°</div>
                </div>
              </div>

              {currentPhase.moonrise && currentPhase.moonset && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-gradient-to-r from-orange-500/10 to-yellow-500/10 rounded-lg border border-orange-500/20">
                    <div className="text-sm text-slate-400 mb-1">Moonrise</div>
                    <div className="text-lg font-semibold text-orange-400">{currentPhase.moonrise}</div>
                  </div>
                  <div className="p-4 bg-gradient-to-r from-purple-500/10 to-blue-500/10 rounded-lg border border-purple-500/20">
                    <div className="text-sm text-slate-400 mb-1">Moonset</div>
                    <div className="text-lg font-semibold text-purple-400">{currentPhase.moonset}</div>
                  </div>
                </div>
              )}

              <div className="p-4 bg-gradient-to-r from-cyan-500/10 to-blue-500/10 rounded-lg border border-cyan-500/20">
                <div className="text-sm text-slate-300 leading-relaxed">
                  {currentPhase.phaseName === 'New Moon' && "The Moon is positioned between Earth and the Sun. Perfect time for new beginnings and setting intentions."}
                  {currentPhase.phaseName === 'Waxing Crescent' && "The Moon is growing brighter each night. A time for building momentum and taking action."}
                  {currentPhase.phaseName === 'First Quarter' && "Half of the Moon is illuminated. A time for making decisions and overcoming challenges."}
                  {currentPhase.phaseName === 'Waxing Gibbous' && "The Moon continues to grow toward fullness. Focus on refinement and persistence."}
                  {currentPhase.phaseName === 'Full Moon' && "The Moon is fully illuminated and at its brightest. Peak energy for completion and celebration."}
                  {currentPhase.phaseName === 'Waning Gibbous' && "The Moon begins to wane. Time for gratitude, sharing wisdom, and giving back."}
                  {currentPhase.phaseName === 'Last Quarter' && "Half of the Moon is illuminated as it wanes. Release what no longer serves you."}
                  {currentPhase.phaseName === 'Waning Crescent' && "The Moon grows darker each night. Perfect for rest, reflection, and letting go."}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7-Day Forecast */}
        <section className="bg-white/5 backdrop-blur-lg rounded-2xl p-8 border border-white/10 shadow-2xl">
          <h2 className="text-3xl font-bold text-cyan-400 mb-8 flex items-center justify-center gap-3">
            <Calendar className="w-8 h-8" />
            7-Day Lunar Forecast
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
            {weeklyForecast.map((phase, index) => (
              <div 
                key={index}
                className="text-center p-4 bg-white/5 rounded-lg border border-white/10 hover:bg-white/10 transition-all duration-300 hover:scale-105 cursor-pointer"
                onClick={() => setSelectedDate(phase.date)}
              >
                <div className="text-sm text-slate-400 mb-2">
                  {format(phase.date, 'EEE MMM d')}
                </div>
                <div className="mb-3">
                  {renderMoonVisual(phase.phase, 'w-12 h-12')}
                </div>
                <div className="text-2xl mb-2">{getMoonEmoji(phase.phaseName)}</div>
                <div className="text-xs font-semibold text-cyan-400 mb-1">
                  {phase.phaseName}
                </div>
                <div className="text-xs text-slate-400 mb-2">
                  {phase.illumination}% lit
                </div>
                {phase.moonrise && phase.moonset && (
                  <div className="text-xs text-slate-500 space-y-1">
                    <div>↑ {phase.moonrise}</div>
                    <div>↓ {phase.moonset}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Fun Facts */}
        <section className="bg-white/5 backdrop-blur-lg rounded-2xl p-8 border border-white/10 shadow-2xl">
          <h2 className="text-2xl font-bold text-cyan-400 mb-6 text-center">
            🌌 Lunar Insights
          </h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="p-6 bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-lg border border-blue-500/20">
              <h3 className="text-lg font-semibold text-cyan-400 mb-3">Did You Know?</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                The Moon's phases repeat in a cycle of approximately 29.53 days, known as a synodic month. 
                This cycle has been used by civilizations for thousands of years to track time and seasons.
              </p>
            </div>
            <div className="p-6 bg-gradient-to-br from-purple-500/10 to-pink-500/10 rounded-lg border border-purple-500/20">
              <h3 className="text-lg font-semibold text-cyan-400 mb-3">Best Viewing</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                The best time to observe the Moon is during its waxing or waning phases when shadows 
                along the terminator (day/night boundary) reveal crater details and surface features.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="relative z-10 text-center py-8 px-4 border-t border-white/10">
        <p className="text-slate-400">
          Keep Lookin up, The universe is always Waiting
        </p>
      </footer>
    </div>
  );
}

export default App;