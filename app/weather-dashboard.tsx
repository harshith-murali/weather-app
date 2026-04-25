"use client";

import {
  CalendarDays,
  CloudRain,
  Compass,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  ThermometerSun,
  Umbrella,
  Wind,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

type Units = "celsius" | "fahrenheit";

type Place = {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

type Forecast = {
  latitude: number;
  longitude: number;
  timezone: string;
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    precipitation: number;
    weather_code: number;
    cloud_cover: number;
    pressure_msl: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    wind_gusts_10m: number;
  };
  current_units: Record<string, string>;
  hourly: {
    time: string[];
    temperature_2m: number[];
    apparent_temperature: number[];
    precipitation_probability: number[];
    precipitation: number[];
    weather_code: number[];
    cloud_cover: number[];
    relative_humidity_2m: number[];
    wind_speed_10m: number[];
    uv_index: number[];
    visibility: number[];
  };
  hourly_units: Record<string, string>;
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    sunrise: string[];
    sunset: string[];
    precipitation_sum: number[];
    precipitation_probability_max: number[];
    wind_speed_10m_max: number[];
  };
  daily_units: Record<string, string>;
};

const defaultPlace: Place = {
  id: 1275339,
  name: "Mumbai",
  admin1: "Maharashtra",
  country: "India",
  latitude: 19.0728,
  longitude: 72.8826,
  timezone: "Asia/Kolkata",
};

const weatherCode: Record<number, { label: string; icon: string; tone: string }> = {
  0: { label: "Clear", icon: "☀", tone: "sunny" },
  1: { label: "Mostly clear", icon: "🌤", tone: "sunny" },
  2: { label: "Partly cloudy", icon: "⛅", tone: "soft" },
  3: { label: "Overcast", icon: "☁", tone: "cloud" },
  45: { label: "Fog", icon: "〰", tone: "cloud" },
  48: { label: "Rime fog", icon: "〰", tone: "cloud" },
  51: { label: "Light drizzle", icon: "🌦", tone: "rain" },
  53: { label: "Drizzle", icon: "🌦", tone: "rain" },
  55: { label: "Dense drizzle", icon: "🌧", tone: "rain" },
  61: { label: "Light rain", icon: "🌦", tone: "rain" },
  63: { label: "Rain", icon: "🌧", tone: "rain" },
  65: { label: "Heavy rain", icon: "🌧", tone: "rain" },
  71: { label: "Light snow", icon: "❄", tone: "snow" },
  73: { label: "Snow", icon: "❄", tone: "snow" },
  75: { label: "Heavy snow", icon: "❄", tone: "snow" },
  80: { label: "Light showers", icon: "🌦", tone: "rain" },
  81: { label: "Showers", icon: "🌧", tone: "rain" },
  82: { label: "Heavy showers", icon: "⛈", tone: "storm" },
  95: { label: "Thunderstorm", icon: "⛈", tone: "storm" },
  96: { label: "Thunderstorm", icon: "⛈", tone: "storm" },
  99: { label: "Thunderstorm", icon: "⛈", tone: "storm" },
};

function formatPlace(place: Place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join(", ");
}

function getWeather(code: number) {
  return weatherCode[code] ?? { label: "Variable", icon: "◌", tone: "soft" };
}

function formatTime(value: string, timeZone?: string) {
  return new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(value));
}

function formatDay(value: string) {
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(`${value}T12:00:00`));
}

function windDirection(degrees: number) {
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return directions[Math.round(degrees / 45) % 8];
}

function sliceDay(forecast: Forecast, dayIndex: number) {
  const date = forecast.daily.time[dayIndex];
  const indices = forecast.hourly.time
    .map((time, index) => ({ time, index }))
    .filter((item) => item.time.startsWith(date))
    .slice(0, 24);

  return indices.map(({ time, index }) => ({
    time,
    temp: forecast.hourly.temperature_2m[index],
    feels: forecast.hourly.apparent_temperature[index],
    rain: forecast.hourly.precipitation_probability[index] ?? 0,
    wind: forecast.hourly.wind_speed_10m[index],
    cloud: forecast.hourly.cloud_cover[index],
    humidity: forecast.hourly.relative_humidity_2m[index],
    uv: forecast.hourly.uv_index[index],
    visibility: forecast.hourly.visibility[index],
    code: forecast.hourly.weather_code[index],
  }));
}

function tempUnit(units: Units) {
  return units === "fahrenheit" ? "F" : "C";
}

function average(values: number[]) {
  if (!values.length) {
    return 0;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function bestWeatherMoment(hours: ReturnType<typeof sliceDay>, timeZone?: string) {
  const dryHours = hours
    .filter((hour) => hour.rain < 35)
    .sort((a, b) => b.temp - a.temp || a.wind - b.wind);

  const best = dryHours[0] ?? hours[0];
  return best ? formatTime(best.time, timeZone).replace(":00", "") : "--";
}

async function fetchForecast(place: Place, units: Units, signal?: AbortSignal): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "precipitation",
      "weather_code",
      "cloud_cover",
      "pressure_msl",
      "wind_speed_10m",
      "wind_direction_10m",
      "wind_gusts_10m",
    ].join(","),
    hourly: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "precipitation_probability",
      "precipitation",
      "weather_code",
      "cloud_cover",
      "wind_speed_10m",
      "uv_index",
      "visibility",
    ].join(","),
    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "sunrise",
      "sunset",
      "precipitation_sum",
      "precipitation_probability_max",
      "wind_speed_10m_max",
    ].join(","),
    timezone: "auto",
    forecast_days: "7",
    temperature_unit: units,
    wind_speed_unit: "kmh",
  });

  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal });
  if (!response.ok) {
    throw new Error("Forecast data is unavailable right now.");
  }

  return response.json();
}

async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({
    name: query,
    count: "6",
    language: "en",
    format: "json",
  });
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal });
  if (!response.ok) {
    throw new Error("Location search is unavailable right now.");
  }
  const data = await response.json();
  return data.results ?? [];
}

export function WeatherDashboard() {
  const [place, setPlace] = useState(defaultPlace);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [units, setUnits] = useState<Units>("celsius");
  const [dayIndex, setDayIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    fetchForecast(place, units, controller.signal)
      .then((data) => {
        setForecast(data);
        setDayIndex(0);
      })
      .catch((issue) => {
        if (issue.name !== "AbortError") {
          setError(issue.message);
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [place, units]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      searchPlaces(query, controller.signal)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const currentWeather = forecast ? getWeather(forecast.current.weather_code) : getWeather(0);
  const selectedHours = useMemo(() => (forecast ? sliceDay(forecast, dayIndex) : []), [forecast, dayIndex]);
  const high = Math.max(...selectedHours.map((hour) => hour.temp), 1);
  const low = Math.min(...selectedHours.map((hour) => hour.temp), 0);
  const averageRain = Math.round(average(selectedHours.map((hour) => hour.rain)));
  const averageHumidity = Math.round(average(selectedHours.map((hour) => hour.humidity)));
  const bestTime = bestWeatherMoment(selectedHours, forecast?.timezone);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const first = results[0];
    if (first) {
      setPlace(first);
      setQuery("");
      setResults([]);
    }
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPlace({
          id: Date.now(),
          name: "Current location",
          country: "Nearby forecast",
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setError("Location permission was not granted.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  return (
    <main className={`dashboard weather-${currentWeather.tone}`}>
      <section className="topbar">
        <div>
          <p className="eyebrow">Atmos Weather</p>
          <h1>{formatPlace(place)}</h1>
        </div>
        <form className="search" onSubmit={submitSearch}>
          <Search aria-hidden="true" size={18} />
          <input
            aria-label="Search city"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search city"
          />
          {query && (
            <div className="searchMenu">
              {searching ? <button type="button">Searching...</button> : null}
              {!searching && results.length === 0 ? <button type="button">No matches</button> : null}
              {results.map((item) => (
                <button
                  key={`${item.id}-${item.latitude}-${item.longitude}`}
                  type="button"
                  onClick={() => {
                    setPlace(item);
                    setQuery("");
                    setResults([]);
                  }}
                >
                  <MapPin size={15} aria-hidden="true" />
                  <span>{formatPlace(item)}</span>
                </button>
              ))}
            </div>
          )}
        </form>
        <div className="controls">
          <button className="iconButton" title="Use current location" onClick={useCurrentLocation} disabled={locating}>
            <LocateFixed size={18} aria-hidden="true" />
          </button>
          <button className="iconButton" title="Refresh forecast" onClick={() => setPlace({ ...place })}>
            <RefreshCw size={18} aria-hidden="true" />
          </button>
          <div className="segmented" aria-label="Temperature units">
            <button className={units === "celsius" ? "active" : ""} onClick={() => setUnits("celsius")}>
              C
            </button>
            <button className={units === "fahrenheit" ? "active" : ""} onClick={() => setUnits("fahrenheit")}>
              F
            </button>
          </div>
        </div>
      </section>

      {error ? <div className="status error">{error}</div> : null}

      <section className="heroPanel">
        <div className="current">
          <div className="weatherScene" aria-hidden="true">
            <div className="sunCore" />
            <div className="cloud cloudOne" />
            <div className="cloud cloudTwo" />
            <div className="rainLines">
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="weatherMark">{currentWeather.icon}</div>
          </div>
          <div>
            <div className="heroMeta">
              <span>
                <MapPin size={14} aria-hidden="true" />
                {forecast ? `${forecast.latitude.toFixed(2)}, ${forecast.longitude.toFixed(2)}` : "--"}
              </span>
              <span>{forecast?.timezone ?? "Local time"}</span>
            </div>
            <p className="condition">{currentWeather.label}</p>
            <div className="tempLine">
              {forecast ? Math.round(forecast.current.temperature_2m) : "--"}°
              <span>{tempUnit(units)}</span>
            </div>
            <p className="muted">
              Feels {forecast ? Math.round(forecast.current.apparent_temperature) : "--"}° | Updated{" "}
              {forecast ? formatTime(forecast.current.time, forecast.timezone) : "--"}
            </p>
            <div className="heroChips">
              <span>{averageRain}% rain avg</span>
              <span>{averageHumidity}% humidity</span>
              <span>Best window {bestTime}</span>
            </div>
          </div>
        </div>
        <div className="sunBand">
          <div>
            <Sun size={18} aria-hidden="true" />
            <span>Sunrise</span>
            <strong>{forecast ? formatTime(forecast.daily.sunrise[dayIndex], forecast.timezone) : "--"}</strong>
          </div>
          <div>
            <CalendarDays size={18} aria-hidden="true" />
            <span>Sunset</span>
            <strong>{forecast ? formatTime(forecast.daily.sunset[dayIndex], forecast.timezone) : "--"}</strong>
          </div>
          <div className="miniCompass">
            <Compass size={20} aria-hidden="true" />
            <span>Wind bearing</span>
            <strong>{forecast ? windDirection(forecast.current.wind_direction_10m) : "--"}</strong>
            <div
              className="needle"
              style={{ transform: `rotate(${forecast?.current.wind_direction_10m ?? 0}deg)` }}
            />
          </div>
        </div>
      </section>

      <section className="metricGrid">
        <Metric icon={<Droplets size={20} />} label="Humidity" value={`${forecast?.current.relative_humidity_2m ?? "--"}%`} progress={forecast?.current.relative_humidity_2m ?? 0} />
        <Metric icon={<Wind size={20} />} label="Wind" value={`${Math.round(forecast?.current.wind_speed_10m ?? 0)} km/h`} detail={forecast ? windDirection(forecast.current.wind_direction_10m) : ""} progress={Math.min(100, (forecast?.current.wind_speed_10m ?? 0) * 2)} />
        <Metric icon={<CloudRain size={20} />} label="Rain" value={`${forecast?.current.precipitation ?? "--"} mm`} progress={Math.min(100, (forecast?.current.precipitation ?? 0) * 24)} />
        <Metric icon={<Compass size={20} />} label="Pressure" value={`${Math.round(forecast?.current.pressure_msl ?? 0)} hPa`} progress={Math.min(100, Math.max(0, ((forecast?.current.pressure_msl ?? 1013) - 960) / 90 * 100))} />
      </section>

      <section className="contentGrid">
        <div className="panel chartPanel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Hourly</p>
              <h2>{forecast ? formatDay(forecast.daily.time[dayIndex]) : "Loading"}</h2>
            </div>
            <div className="smallPill">
              <ThermometerSun size={15} aria-hidden="true" />
              {forecast ? `${Math.round(forecast.daily.temperature_2m_min[dayIndex])}° / ${Math.round(forecast.daily.temperature_2m_max[dayIndex])}°` : "--"}
            </div>
          </div>
          <div className="chart" aria-label="Hourly temperature chart">
            {loading ? <div className="status">Loading forecast...</div> : null}
            {selectedHours.map((hour, index) => {
              const height = ((hour.temp - low) / Math.max(high - low, 1)) * 58 + 18;
              return (
                <div className="barSlot" key={hour.time}>
                  <span className="barTemp">{Math.round(hour.temp)}°</span>
                  <div className="barTrack">
                    <div className="bar" style={{ height: `${height}%` }} />
                  </div>
                  <span className="barIcon">{getWeather(hour.code).icon}</span>
                  <span className="rainDot" style={{ opacity: Math.max(0.18, hour.rain / 100) }} />
                  <span className="barTime">{index % 3 === 0 ? formatTime(hour.time, forecast?.timezone).replace(":00", "") : ""}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel detailPanel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Selected Day</p>
              <h2>Weather Mix</h2>
            </div>
            <Umbrella size={21} aria-hidden="true" />
          </div>
          <div className="rings">
            <Ring label="Rain" value={forecast?.daily.precipitation_probability_max[dayIndex] ?? 0} />
            <Ring label="Clouds" value={Math.round(selectedHours.reduce((sum, hour) => sum + hour.cloud, 0) / Math.max(selectedHours.length, 1))} />
            <Ring label="UV" value={Math.min(100, Math.round(((Math.max(...selectedHours.map((hour) => hour.uv), 0) || 0) / 11) * 100))} suffix="" />
          </div>
          <div className="detailRows">
            <div>
              <span>Precipitation</span>
              <strong>{forecast?.daily.precipitation_sum[dayIndex] ?? "--"} mm</strong>
            </div>
            <div>
              <span>Max wind</span>
              <strong>{Math.round(forecast?.daily.wind_speed_10m_max[dayIndex] ?? 0)} km/h</strong>
            </div>
            <div>
              <span>Visibility</span>
              <strong>{selectedHours[12] ? `${Math.round(selectedHours[12].visibility / 1000)} km` : "--"}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="dailyStrip" aria-label="Seven day forecast">
        {forecast?.daily.time.map((day, index) => {
          const item = getWeather(forecast.daily.weather_code[index]);
          return (
            <button className={index === dayIndex ? "day active" : "day"} key={day} onClick={() => setDayIndex(index)}>
              <span>{formatDay(day).split(",")[0]}</span>
              <strong>{item.icon}</strong>
              <small>{item.label}</small>
              <b>
                {Math.round(forecast.daily.temperature_2m_max[index])}° / {Math.round(forecast.daily.temperature_2m_min[index])}°
              </b>
              <span className="dayTrack">
                <i style={{ width: `${forecast.daily.precipitation_probability_max[index]}%` }} />
              </span>
            </button>
          );
        })}
      </section>
    </main>
  );
}

function Metric({
  icon,
  label,
  value,
  detail,
  progress,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail?: string;
  progress?: number;
}) {
  return (
    <div className="metric">
      <div className="metricIcon">{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
      {detail ? <small>{detail}</small> : null}
      <div className="metricTrack">
        <i style={{ width: `${Math.max(4, Math.min(progress ?? 0, 100))}%` }} />
      </div>
    </div>
  );
}

function Ring({ label, value, suffix = "%" }: { label: string; value: number; suffix?: string }) {
  const angle = Math.max(0, Math.min(value, 100)) * 3.6;
  return (
    <div className="ring" style={{ background: `conic-gradient(var(--accent) ${angle}deg, rgba(255,255,255,.16) 0deg)` }}>
      <div>
        <strong>
          {value}
          {suffix}
        </strong>
        <span>{label}</span>
      </div>
    </div>
  );
}
