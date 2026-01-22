const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8080;
const cache = new Map();
const CACHE_TTL = 10 * 60 * 1000;

function getWeatherCondition(code) {
    const conditions = {
        0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
        45: 'Foggy', 48: 'Fog depositing rime',
        51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
        61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
        71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow',
        80: 'Slight rain showers', 81: 'Moderate rain showers',
        95: 'Thunderstorm'
    };
    return conditions[code] || 'Unknown';
}

app.get('/', (req, res) => {
    res.json({
        status: 'OK',
        service: 'Weather API',
        endpoints: ['/api/weather'],
        timestamp: new Date().toISOString()
    });
});

app.get('/api/weather', async (req, res) => {
    try {
        const city = req.query.city || 'Warsaw';
        console.log(`Request for: ${city}`);
        
        const cacheKey = city.toLowerCase();
        const cached = cache.get(cacheKey);
        
        if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
            console.log(`Cache hit for ${city}`);
            const response = { ...cached.data };
            response.source = 'cache';
            return res.json(response);
        }
        
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
        const geoRes = await axios.get(geoUrl);
        
        if (!geoRes.data.results || geoRes.data.results.length === 0) {
            return res.status(404).json({ error: 'City not found' });
        }
        
        const loc = geoRes.data.results[0];
        
        const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,precipitation,wind_speed_10m,weather_code&timezone=auto`;
        const weatherRes = await axios.get(weatherUrl);
        const w = weatherRes.data;
        
        const response = {
            city: loc.name,
            latitude: loc.latitude,
            longitude: loc.longitude,
            source: 'api',
            timestamp: Date.now(),
            current: {
                temperature: w.current.temperature_2m,
                wind_speed: w.current.wind_speed_10m,
                precipitation: w.current.precipitation,
                weather_code: w.current.weather_code,
                condition: getWeatherCondition(w.current.weather_code)
            }
        };
        
        cache.set(cacheKey, {
            timestamp: Date.now(),
            data: response
        });
        
        res.json(response);
        
    } catch (error) {
        console.error('Error:', error.message);
        res.status(500).json({ error: 'Server error' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});