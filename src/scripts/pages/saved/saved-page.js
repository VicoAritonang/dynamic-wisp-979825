import { getSavedStories, deleteSavedStory } from '../../utils/idb.js';

export default class SavedPage {
  async render() {
    return `
      <section class="container">
        <h2>Saved Stories</h2>
        <div id="saved-list"></div>
      </section>
    `;
  }

  async afterRender() {
    const list = await getSavedStories();
    const container = document.getElementById('saved-list');
    if (!container) return;
    if (!list || list.length === 0) {
      container.innerHTML = '<p>Tidak ada cerita yang disimpan.</p>';
      return;
    }
    container.innerHTML = `
      <div class="stories-grid">
        ${list
          .map(
            (story) => `
              <div class="story-card" data-id="${story.id}">
                <img src="${story.photoUrl}" alt="${story.description || 'Story photo'}" loading="lazy">
                <div class="story-content">
                  <p>${story.description || 'No description'}</p>
                  <small>By: ${story.name || 'Unknown'}</small>
                  <small>Created: ${new Date(story.createdAt).toLocaleDateString()}</small>
                  <div class="card-actions">
                    <button class="btn btn-danger" data-action="delete">Hapus dari Simpanan</button>
                  </div>
                </div>
              </div>
            `
          )
          .join('')}
      </div>
    `;

    container.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action="delete"]');
      if (!btn) return;
      const card = btn.closest('.story-card');
      const id = card?.dataset.id;
      if (!id) return;
      await deleteSavedStory(id);
      card.remove();
      if (!container.querySelector('.story-card')) {
        container.innerHTML = '<p>Tidak ada cerita yang disimpan.</p>';
      }
    });
  }
}