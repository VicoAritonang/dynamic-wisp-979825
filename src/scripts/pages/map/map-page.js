import { getStories } from '../../data/api.js';
import { saveStories, getCachedStories, getSavedStories } from '../../utils/idb.js';

export default class MapPage {
  async render() {
    return `
      <section class="map-container">
        <h2>Stories Map</h2>
        <div id="map" class="map-view"></div>
        <div id="stories-list" class="stories-list"></div>
      </section>
    `;
  }

  async afterRender() {
    // Load map library
    await this.loadLeaflet();
    
    // Initialize map
    this.initMap();
    
    // Load stories
    await this.loadStories();
  }

  loadLeaflet() {
    return new Promise((resolve, reject) => {
      // Check if Leaflet is already loaded
      if (window.L) {
        resolve();
        return;
      }

      // Create link element for Leaflet CSS
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);

      // Create script element for Leaflet JS
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = resolve;
      script.onerror = reject;
      document.body.appendChild(script);
    });
  }

  initMap() {
    // Wait for Leaflet to be loaded
    const checkLeaflet = setInterval(() => {
      if (window.L) {
        clearInterval(checkLeaflet);
        
        // Initialize the map
        const map = L.map('map').setView([0, 0], 2);
        
        // Add tile layer
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(map);
        
        // Store map instance
        this.map = map;
        
        // Add click event to get coordinates
        map.on('click', (e) => {
          // If we're in add story mode, update the form
          const latInput = document.getElementById('lat');
          const lonInput = document.getElementById('lon');
          
          if (latInput && lonInput) {
            latInput.value = e.latlng.lat;
            lonInput.value = e.latlng.lng;
          }
        });
      }
    }, 100);
  }

  async loadStories() {
    try {
      const result = await getStories({ location: 1 });
      
      if (result.error) {
        console.error('Error fetching stories:', result.message);
        const cached = await getCachedStories();
        const savedLocal = await getSavedStories();
        const merged = [...(cached || [])];
        const byId = new Map(merged.map(s => [s.id, s]));
        (savedLocal || []).forEach(s => { if (!byId.has(s.id)) merged.push(s); });
        if (merged.length > 0) {
          this.displayStoriesList(merged);
          this.addMarkersToMap(merged);
          return;
        }
        const storiesList = document.getElementById('stories-list');
        if (storiesList) {
          storiesList.innerHTML = '<p>Data tidak dapat dimuat dari API. Silakan login untuk melihat cerita atau coba lagi nanti.</p>';
        }
        return;
      }
      
      let stories = result.listStory || result.list || [];
      try {
        const savedLocal = await getSavedStories();
        if (savedLocal && savedLocal.length) {
          const byId = new Map(stories.map(s => [s.id, s]));
          savedLocal.forEach(s => { if (!byId.has(s.id)) stories.push(s); });
        }
      } catch (_) {}
      this.displayStoriesList(stories);
      this.addMarkersToMap(stories);

      await saveStories(stories.filter(s => s.id));
    } catch (error) {
      try {
        const cached = await getCachedStories();
        const savedLocal = await getSavedStories();
        const merged = [...cached];
        const byId = new Map(merged.map(s => [s.id, s]));
        (savedLocal || []).forEach(s => { if (!byId.has(s.id)) merged.push(s); });
        if (merged.length > 0) {
          this.displayStoriesList(merged);
          this.addMarkersToMap(merged);
          return;
        }
      } catch (_) {}
      console.error('Error loading stories:', error);
      const storiesList = document.getElementById('stories-list');
      if (storiesList) {
        storiesList.innerHTML = '<p>Terjadi kesalahan memuat data dan tidak ada cache. Periksa koneksi atau login untuk akses API.</p>';
      }
    }
  }

  displayStoriesList(stories) {
    const storiesList = document.getElementById('stories-list');
    if (!storiesList) return;
    
    if (stories.length === 0) {
      storiesList.innerHTML = '<p>No stories found.</p>';
      return;
    }
    
    storiesList.innerHTML = `
      <h3>Stories List</h3>
      <div class="stories-grid">
        ${stories.map(story => `
          <div class="story-card" data-id="${story.id}">
            <img src="${story.photoUrl}" alt="${story.description || 'Story photo'}" loading="lazy">
            <div class="story-content">
              <p>${story.description || 'No description'}</p>
              <small>By: ${story.name || 'Unknown'}</small>
              <small>Created: ${new Date(story.createdAt).toLocaleDateString()}</small>
              <small>Location: ${story.lat ?? '-'}, ${story.lon ?? '-'}</small>
              <div class="card-actions">
                <button class="btn btn-primary" data-action="save">Simpan Cerita</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    storiesList.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action="save"]');
      if (!btn) return;
      const card = btn.closest('.story-card');
      const id = card?.dataset.id;
      if (!id) return;
      const story = stories.find((s) => s.id === id);
      if (!story) return;
      const { saveStory } = await import('../../utils/idb.js');
      await saveStory(story);
      btn.textContent = 'Tersimpan';
      btn.disabled = true;
    });
  }

  addMarkersToMap(stories) {
    if (!this.map) return;
    
    // Clear existing markers
    if (this.markersLayer) {
      this.markersLayer.clearLayers();
    } else {
      this.markersLayer = L.layerGroup().addTo(this.map);
    }
    
    // Add markers for each story
    stories.forEach(story => {
      if (story.lat != null && story.lon != null) {
        const marker = L.marker([story.lat, story.lon]).addTo(this.markersLayer);
        marker.bindPopup(`
          <div class="map-popup">
            <img src="${story.photoUrl}" alt="${story.description || 'Story photo'}" width="150">
            <p>${story.description || 'No description'}</p>
            <small>Created: ${new Date(story.createdAt).toLocaleDateString()}</small>
          </div>
        `);
        
        // Add click event to show story details
        marker.on('click', () => {
          // Highlight the corresponding story card
          document.querySelectorAll('.story-card').forEach(card => {
            card.classList.remove('highlight');
            if (card.dataset.id === story.id) {
              card.classList.add('highlight');
              card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          });
        });
      }
    });
    
    // Fit map to bounds if we have markers
    if (stories.some(s => s.lat && s.lon)) {
      const bounds = stories
        .filter(s => s.lat && s.lon)
        .map(s => [s.lat, s.lon]);
      
      if (bounds.length > 0) {
        this.map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }
}