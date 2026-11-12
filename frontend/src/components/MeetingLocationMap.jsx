import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './MeetingLocationMap.css';

const MOROCCO = [31.7917, -7.0926];
const photonCache = new Map();
const nominatimCache = new Map();
let nextNominatimRequestAt = 0;
const coordinate = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));

function formatAddress(properties = {}) {
  const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
  return street || properties.name || properties.district || properties.suburb || '';
}

function cityName(properties = {}) {
  return properties.city || properties.locality || properties.town || properties.village || properties.municipality || properties.county || '';
}

function featureLabel(properties = {}) {
  return [properties.name, formatAddress(properties), cityName(properties), properties.country].filter(Boolean)
    .filter((value, index, all) => all.indexOf(value) === index).join(', ');
}

async function nominatimRequest(path, params, signal) {
  const slot = Math.max(Date.now(), nextNominatimRequestAt);
  nextNominatimRequestAt = slot + 1100;
  const delay = slot - Date.now();
  if (delay > 0) await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, delay);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const response = await fetch(`https://nominatim.openstreetmap.org/${path}?${params}`, {
    signal,
    headers: { 'Accept-Language': 'fr' }
  });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  return response.json();
}

function fromNominatim(item) {
  const a = item.address || {};
  return {
    geometry: { coordinates: [Number(item.lon), Number(item.lat)] },
    properties: {
      name: item.name || '',
      housenumber: a.house_number || '',
      street: a.road || a.pedestrian || a.footway || a.path || '',
      city: a.city || a.town || a.village || a.municipality || a.city_district || '',
      district: a.suburb || a.neighbourhood || a.district || '',
      country: a.country || ''
    }
  };
}

function MapCanvas({ position, onPositionChange, onTileError, editable, expanded = false }) {
  const elementRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const callbackRef = useRef({ onPositionChange, onTileError });
  callbackRef.current = { onPositionChange, onTileError };

  useEffect(() => {
    if (!elementRef.current || mapRef.current) return undefined;
    const initial = coordinate(position?.lat) && coordinate(position?.lng)
      ? [Number(position.lat), Number(position.lng)] : MOROCCO;
    const map = L.map(elementRef.current, {
      center: initial,
      zoom: coordinate(position?.lat) && coordinate(position?.lng) ? 15 : 5,
      scrollWheelZoom: false,
      zoomControl: true,
      attributionControl: true
    });
    mapRef.current = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map).on('tileerror', () => callbackRef.current.onTileError?.());

    const markerIcon = L.divIcon({ className: 'meeting-map-marker', html: '<span></span>', iconSize: [24, 32], iconAnchor: [12, 30] });
    const notifyMarkerPosition = () => {
      const point = markerRef.current?.getLatLng();
      if (point) callbackRef.current.onPositionChange?.({ lat: point.lat, lng: point.lng });
    };
    const placeMarker = (latlng, moveMap = false) => {
      if (markerRef.current) markerRef.current.setLatLng(latlng);
      else {
        markerRef.current = L.marker(latlng, { icon: markerIcon, draggable: Boolean(editable), keyboard: true }).addTo(map);
        markerRef.current.on('dragend', notifyMarkerPosition);
        markerRef.current.on('click', notifyMarkerPosition);
      }
      if (moveMap) map.flyTo(latlng, Math.max(map.getZoom(), 15), { duration: 0.35 });
    };

    if (coordinate(position?.lat) && coordinate(position?.lng)) placeMarker(initial);
    if (editable) {
      map.on('click', (event) => {
        placeMarker(event.latlng);
        callbackRef.current.onPositionChange?.({ lat: event.latlng.lat, lng: event.latlng.lng });
      });
    }
    requestAnimationFrame(() => map.invalidateSize());
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // The map is initialized once; position updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const hasPoint = coordinate(position?.lat) && coordinate(position?.lng);
    if (hasPoint) {
      const point = [Number(position.lat), Number(position.lng)];
      if (markerRef.current) markerRef.current.setLatLng(point);
      else {
        const icon = L.divIcon({ className: 'meeting-map-marker', html: '<span></span>', iconSize: [24, 32], iconAnchor: [12, 30] });
        markerRef.current = L.marker(point, { icon, draggable: Boolean(editable), keyboard: true }).addTo(map);
        const notifyMarkerPosition = () => {
          const moved = markerRef.current.getLatLng();
          callbackRef.current.onPositionChange?.({ lat: moved.lat, lng: moved.lng });
        };
        markerRef.current.on('dragend', notifyMarkerPosition);
        markerRef.current.on('click', notifyMarkerPosition);
      }
      if (editable) map.setView(point, Math.max(map.getZoom(), 15));
    } else if (markerRef.current) {
      map.removeLayer(markerRef.current);
      markerRef.current = null;
    }
    if (expanded) requestAnimationFrame(() => map.invalidateSize());
  }, [position?.lat, position?.lng, expanded, editable]);

  return <div ref={elementRef} className={`meeting-map-canvas${expanded ? ' expanded' : ''}`} onWheel={(event) => {
    if (!event.currentTarget.classList.contains('meeting-map-focused')) event.stopPropagation();
  }} onClick={(event) => { event.currentTarget.classList.add('meeting-map-focused'); mapRef.current?.scrollWheelZoom.enable(); }} onMouseLeave={(event) => { event.currentTarget.classList.remove('meeting-map-focused'); mapRef.current?.scrollWheelZoom.disable(); }} />;
}

export default function MeetingLocationMap({
  place = '', address = '', city = '', latitude = null, longitude = null,
  onAddressChange, onCityChange, onPositionChange, onLocationSelect,
  editable = false, showActions = false, title = 'Carte du lieu'
}) {
  const [query, setQuery] = useState([place, address, city].filter(Boolean).join(', '));
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [mapMessage, setMapMessage] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [searchQueryDirty, setSearchQueryDirty] = useState(false);
  const controllerRef = useRef(null);
  const reverseControllerRef = useRef(null);
  const position = useMemo(() => coordinate(latitude) && coordinate(longitude)
    ? { lat: Number(latitude), lng: Number(longitude) } : null, [latitude, longitude]);
  const displayedQuery = searchQueryDirty ? query : [place, address, city].filter(Boolean).join(', ');
  const fullAddress = [place, address, city].filter(Boolean).join(', ');
  const havePosition = Boolean(position);

  const handleMapPositionChange = async (point) => {
    onPositionChange?.(point);
    reverseControllerRef.current?.abort();
    const controller = new AbortController();
    reverseControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => { timedOut = true; controller.abort(); }, 10000);
    setMapMessage('Recherche de l’adresse du repère…');
    try {
      const cacheKey = `reverse:${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
      let feature = nominatimCache.get(cacheKey);
      if (!feature) {
        const params = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', zoom: '18', lat: String(point.lat), lon: String(point.lng) });
        const data = await nominatimRequest('reverse', params, controller.signal);
        feature = data?.lat && data?.lon ? fromNominatim(data) : null;
        if (feature) nominatimCache.set(cacheKey, feature);
      }
      if (controller.signal.aborted) return;
      if (!feature) {
        setMapMessage('Adresse introuvable pour ce repère. Vous pouvez la saisir manuellement.');
        return;
      }
      const properties = feature.properties || {};
      const foundAddress = formatAddress(properties);
      const foundCity = cityName(properties);
      if (onLocationSelect) onLocationSelect({ address: foundAddress, city: foundCity, lat: point.lat, lng: point.lng });
      else {
        if (foundAddress) onAddressChange?.(foundAddress);
        if (foundCity) onCityChange?.(foundCity);
      }
      setMapMessage(foundAddress || foundCity
        ? 'Adresse mise à jour depuis la position choisie.'
        : 'Position enregistrée. Saisissez l’adresse et la ville manuellement.');
    } catch (error) {
      if (reverseControllerRef.current === controller && (error.name !== 'AbortError' || timedOut)) {
        setMapMessage('Adresse non trouvée ou service indisponible. Le repère est enregistré ; vous pouvez saisir l’adresse manuellement.');
      }
    } finally {
      clearTimeout(timeoutId);
    }
  };

  useEffect(() => {
    if (!editable || query.trim().length < 3) { controllerRef.current?.abort(); setSuggestions([]); return undefined; }
    const cached = photonCache.get(query.trim().toLocaleLowerCase());
    if (cached) { controllerRef.current?.abort(); setSuggestions(cached); return undefined; }
    const timer = setTimeout(async () => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setSearching(true);
      setMapMessage('');
      try {
        const params = new URLSearchParams({ q: query.trim(), lang: 'fr', limit: '5', lat: '33.5731', lon: '-7.5898', zoom: '10' });
        const response = await fetch(`https://photon.komoot.io/api/?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error('geocoder');
        const data = await response.json();
        const items = (data.features || []).filter((item) => Number.isFinite(item.geometry?.coordinates?.[0]) && Number.isFinite(item.geometry?.coordinates?.[1]));
        photonCache.set(query.trim().toLocaleLowerCase(), items);
        setSuggestions(items);
        if (!items.length) setMapMessage('Aucune position trouvée. La réunion peut être enregistrée sans carte.');
      } catch (error) {
        if (error.name !== 'AbortError') setMapMessage('Recherche indisponible. La réunion peut être enregistrée sans carte.');
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 1000);
    return () => { clearTimeout(timer); controllerRef.current?.abort(); };
  }, [query, editable]);

  const searchAddress = async () => {
    const nextQuery = (searchQueryDirty ? query : [place, address, city].filter(Boolean).join(', ')).trim();
    if (nextQuery.length < 3) {
      setMapMessage('Saisissez une adresse et une ville avant de lancer la recherche.');
      return;
    }
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSearching(true);
    setMapMessage('Localisation de l’adresse…');
    setSuggestions([]);
    try {
      const key = `search:${nextQuery.toLocaleLowerCase()}`;
      let items = nominatimCache.get(key);
      if (!items) {
        let timedOut = false;
        const timeoutId = setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
        const params = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', limit: '5', q: nextQuery });
        try {
          const data = await nominatimRequest('search', params, controller.signal);
          items = (data || []).map(fromNominatim).filter((item) => Number.isFinite(item.geometry.coordinates[0]) && Number.isFinite(item.geometry.coordinates[1]));
          nominatimCache.set(key, items);
        } catch (error) {
          if (timedOut) throw new Error('Geocoding timeout');
          throw error;
        } finally {
          clearTimeout(timeoutId);
        }
      }
      if (controller.signal.aborted) return;
      if (items.length) {
        applyFeature(items[0]);
        setMapMessage('Adresse localisée. Vérifiez le repère et déplacez-le si nécessaire.');
      } else setMapMessage('Aucune position trouvée. Vérifiez l’adresse ou déplacez le repère sur la carte.');
    } catch (error) {
      if (error.name !== 'AbortError') setMapMessage('Le service de recherche est indisponible. Réessayez ou placez le repère directement sur la carte.');
    } finally {
      if (controllerRef.current === controller) setSearching(false);
    }
  };

  const applyFeature = (feature) => {
    const properties = feature.properties || {};
    const [lng, lat] = feature.geometry.coordinates;
    const parsedAddress = formatAddress(properties);
    const parsedCity = cityName(properties);
    if (onLocationSelect) onLocationSelect({ address: parsedAddress, city: parsedCity, lat, lng });
    else {
      if (parsedAddress) onAddressChange?.(parsedAddress);
      if (parsedCity) onCityChange?.(parsedCity);
      onPositionChange?.({ lat, lng });
    }
    setSearchQueryDirty(false);
    setSuggestions([]);
    setMapMessage('Position trouvée. Vous pouvez déplacer le repère pour ajuster le lieu.');
  };

  const locateCurrent = () => {
    if (!navigator.geolocation) { setMapMessage('La géolocalisation n’est pas disponible sur cet appareil.'); return; }
    setMapMessage('Recherche de votre position…');
    navigator.geolocation.getCurrentPosition((result) => {
      handleMapPositionChange({ lat: result.coords.latitude, lng: result.coords.longitude });
    }, () => setMapMessage('Position non accessible. Vérifiez l’autorisation du navigateur.'), { enableHighAccuracy: true, timeout: 10000 });
  };

  const copyAddress = async () => {
    try { await navigator.clipboard.writeText(fullAddress); setMapMessage('Adresse copiée.'); }
    catch { setMapMessage('Copie impossible depuis ce navigateur.'); }
  };
  const routeUrl = havePosition
    ? `https://www.openstreetmap.org/directions?to=${encodeURIComponent(`${position.lat},${position.lng}`)}`
    : `https://www.openstreetmap.org/search?query=${encodeURIComponent(fullAddress)}`;

  return <section className={`meeting-location-map ${editable ? 'is-editable' : 'is-readonly'}`} aria-label={title}>
    {editable && <>
      <label className="meeting-map-search-label" htmlFor="meeting-location-search">Rechercher un lieu ou une adresse</label>
      <div className="meeting-map-search-row">
        <input id="meeting-location-search" value={displayedQuery} onChange={(event) => { setQuery(event.target.value); setSearchQueryDirty(true); setMapMessage(''); }} placeholder="Nom du lieu et ville (ex. Café, Casablanca)" autoComplete="off" aria-autocomplete="list" aria-expanded={suggestions.length > 0} />
        <button type="button" onClick={searchAddress} disabled={searching || (searchQueryDirty ? query.trim().length < 3 : !place && !address && !city)}>{searching ? 'Recherche…' : 'Rechercher le lieu'}</button>
      </div>
      {mapMessage && <p className="meeting-map-status" role="status">{mapMessage}</p>}
      {searching && <small className="meeting-map-status">Recherche des adresses…</small>}
      {suggestions.length > 0 && <ul className="meeting-map-suggestions" role="listbox">{suggestions.map((feature, index) => <li key={`${feature.properties?.osm_id || index}-${index}`}><button type="button" role="option" onClick={() => applyFeature(feature)}>{featureLabel(feature.properties)}</button></li>)}</ul>}
      <button type="button" className="meeting-map-geolocate" onClick={locateCurrent}>Utiliser ma position actuelle</button>
    </>}
    {(editable || havePosition) && <><MapCanvas position={position} onPositionChange={editable ? handleMapPositionChange : null} onTileError={() => setMapMessage('Les tuiles de la carte ne sont pas disponibles. Vérifiez votre connexion ; l’adresse et les coordonnées restent enregistrées.')} editable={editable} expanded={expanded} /><small className="meeting-map-attribution">© OpenStreetMap</small></>}
    {!editable && mapMessage && <p className="meeting-map-status" role="status">{mapMessage}</p>}
    {!editable && !havePosition && fullAddress && <a className="meeting-map-search-link" href={routeUrl} target="_blank" rel="noreferrer">Rechercher sur la carte</a>}
    {showActions && fullAddress && havePosition && <div className="meeting-map-actions">
      <a href={routeUrl} target="_blank" rel="noreferrer">Itinéraire</a>
      <button type="button" onClick={copyAddress}>Copier l’adresse</button>
      <button type="button" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Réduire la carte' : 'Agrandir la carte'}</button>
    </div>}
  </section>;
}
