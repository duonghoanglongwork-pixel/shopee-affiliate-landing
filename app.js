document.addEventListener('DOMContentLoaded', () => {
  let products = [];
  let affiliateSuffix = localStorage.getItem('shopee_aff_suffix') || '';

  // DOM Elements
  const searchInput = document.getElementById('search-input');
  const sortFilter = document.getElementById('sort-filter');
  const priceFilter = document.getElementById('price-filter');
  const productsGrid = document.getElementById('products-grid');
  const emptyState = document.getElementById('empty-state');
  
  // Stat Elements
  const statCount = document.getElementById('stat-count');
  const statAvgPrice = document.getElementById('stat-avg-price');
  const statMaxDiscount = document.getElementById('stat-max-discount');
  
  // Settings Panel Elements
  const settingsToggle = document.getElementById('settings-toggle');
  const settingsPanel = document.getElementById('settings-panel');
  const affInput = document.getElementById('aff-input');
  const saveSettings = document.getElementById('save-settings');

  // Load Settings
  affInput.value = affiliateSuffix;

  // Toggle Settings Panel
  settingsToggle.addEventListener('click', () => {
    settingsPanel.classList.toggle('active');
  });

  // Save Settings
  saveSettings.addEventListener('click', () => {
    affiliateSuffix = affInput.value.trim();
    localStorage.setItem('shopee_aff_suffix', affiliateSuffix);
    settingsPanel.classList.remove('active');
    renderProducts(); // Re-render to update links
    alert('Đã lưu cấu hình link Affiliate!');
  });

  // Fetch data
  fetch('data/items.json')
    .then(response => response.json())
    .then(data => {
      products = parseData(data);
      calculateStats(products);
      renderProducts();
    })
    .catch(error => {
      console.error('Lỗi khi tải dữ liệu sản phẩm:', error);
      productsGrid.innerHTML = `<div class="empty-state" style="display:block;">❌ Không thể tải dữ liệu sản phẩm. Hãy chạy tool crawler trước.</div>`;
    });

  // Add event listeners for filter and search
  searchInput.addEventListener('input', filterAndRender);
  sortFilter.addEventListener('change', filterAndRender);
  priceFilter.addEventListener('change', filterAndRender);

  /**
   * Parse raw data and clean price, sold and discount fields
   */
  function parseData(rawItems) {
    return rawItems.map((item, idx) => {
      // Clean Price: parse "80.000 ₫ - 80.000 ₫ -38%" or "163.800 ₫" to integer
      let priceNum = 0;
      let priceRaw = item.price || '';
      
      if (typeof priceRaw === 'string') {
        let cleanStr = priceRaw.replace(/[^0-9]/g, '');
        // If it was a range like "80.000 ₫ - 80.000 ₫ -38%", cleanStr becomes "800008000038"
        // Let's take the first part
        if (priceRaw.includes(' - ')) {
          const firstPart = priceRaw.split(' - ')[0];
          cleanStr = firstPart.replace(/[^0-9]/g, '');
        }
        priceNum = parseInt(cleanStr, 10) || 0;
      } else if (typeof priceRaw === 'number') {
        priceNum = priceRaw;
      }

      // Clean discount
      let discPercent = 0;
      let discRaw = item.discount || '';
      if (discRaw) {
        discPercent = parseInt(discRaw.replace(/[^0-9]/g, ''), 10) || 0;
      }

      // Clean Rating
      let ratingNum = parseFloat(item.rating) || 0;

      // Clean Sold count
      let soldNum = 0;
      let soldRaw = item.sold_text || item.sold || '';
      if (typeof soldRaw === 'string') {
        let match = soldRaw.replace(/[^0-9kK+.]/g, '');
        if (match.toLowerCase().includes('k')) {
          let num = parseFloat(match.replace(/[kK+]/g, ''));
          soldNum = Math.round(num * 1000);
        } else {
          soldNum = parseInt(match.replace(/[^0-9]/g, ''), 10) || 0;
        }
      } else if (typeof soldRaw === 'number') {
        soldNum = soldRaw;
      }

      // Estimate original price if discount exists
      let origPrice = 0;
      if (discPercent > 0 && priceNum > 0) {
        origPrice = Math.round(priceNum / (1 - (discPercent / 100)));
      }

      return {
        id: item.product_id || idx,
        name: item.name,
        price: priceNum,
        origPrice: origPrice,
        discount: discPercent,
        rating: ratingNum,
        sold: soldNum,
        link: item.link,
        image: item.image
      };
    });
  }

  /**
   * Calculate market statistics
   */
  function calculateStats(items) {
    if (items.length === 0) return;
    
    // Count
    statCount.textContent = items.length;

    // Average Price
    const validPrices = items.filter(i => i.price > 0);
    const avg = validPrices.reduce((sum, item) => sum + item.price, 0) / (validPrices.length || 1);
    statAvgPrice.textContent = formatVND(avg);

    // Max Discount
    const maxDisc = items.reduce((max, item) => item.discount > max ? item.discount : max, 0);
    statMaxDiscount.textContent = maxDisc > 0 ? `-${maxDisc}%` : 'Không có';
  }

  /**
   * Format number as VND currency
   */
  function formatVND(value) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Math.round(value));
  }

  /**
   * Render Star Rating SVG
   */
  function getRatingStarsHTML(rating) {
    let html = '';
    const roundedRating = Math.round(rating) || 5;
    for (let i = 1; i <= 5; i++) {
      if (i <= roundedRating) {
        html += `<svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
      } else {
        html += `<svg viewBox="0 0 24 24" style="color:var(--text-muted);"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
      }
    }
    return html;
  }

  /**
   * Filter and Render Products
   */
  let filteredProducts = [];
  
  function filterAndRender() {
    const query = searchInput.value.toLowerCase().trim();
    const sortBy = sortFilter.value;
    const priceRange = priceFilter.value;

    filteredProducts = products.filter(p => {
      // Search term
      const matchesSearch = p.name.toLowerCase().includes(query);
      
      // Price range filter
      let matchesPrice = true;
      if (priceRange === 'under-100') {
        matchesPrice = p.price < 100000;
      } else if (priceRange === '100-200') {
        matchesPrice = p.price >= 100000 && p.price <= 200000;
      } else if (priceRange === '200-500') {
        matchesPrice = p.price >= 200000 && p.price <= 500000;
      } else if (priceRange === 'over-500') {
        matchesPrice = p.price > 500000;
      }

      return matchesSearch && matchesPrice;
    });

    // Sort logic
    if (sortBy === 'rating') {
      filteredProducts.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'sold') {
      filteredProducts.sort((a, b) => b.sold - a.sold);
    } else if (sortBy === 'price-asc') {
      filteredProducts.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      filteredProducts.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'discount') {
      filteredProducts.sort((a, b) => b.discount - a.discount);
    }

    renderProducts(filteredProducts);
  }

  /**
   * Render Products Grid
   */
  function renderProducts(itemsToRender = products) {
    productsGrid.innerHTML = '';
    
    if (itemsToRender.length === 0) {
      emptyState.style.display = 'block';
      return;
    }
    
    emptyState.style.display = 'none';

    itemsToRender.forEach(p => {
      // Append affiliate suffix to link if configured
      let finalLink = p.link;
      if (affiliateSuffix) {
        if (finalLink.includes('?')) {
          finalLink += `&${affiliateSuffix}`;
        } else {
          finalLink += `?${affiliateSuffix}`;
        }
      }

      const card = document.createElement('div');
      card.className = 'product-card';
      card.id = `prod-${p.id}`;

      const discountBadge = p.discount > 0 ? `<div class="discount-badge">-${p.discount}%</div>` : '';
      const oldPrice = p.origPrice > 0 ? `<span class="price-old">${formatVND(p.origPrice)}</span>` : '';
      const soldText = p.sold > 0 ? `<span class="sold-count">Đã bán ${(p.sold >= 1000) ? (p.sold / 1000).toFixed(1) + 'k' : p.sold}</span>` : 'Mới';

      card.innerHTML = `
        <div class="product-img-wrap">
          <img class="product-img" src="${p.image}" alt="${p.name}" loading="lazy">
          ${discountBadge}
        </div>
        <div class="product-info">
          <h4 class="product-name" title="${p.name}">${p.name}</h4>
          <div class="product-meta">
            <div class="rating-stars">
              ${getRatingStarsHTML(p.rating)}
              <span style="margin-left: 4px; font-weight:600;">${p.rating > 0 ? p.rating.toFixed(1) : '5.0'}</span>
            </div>
            ${soldText}
          </div>
          <div class="price-row">
            <span class="price-current">${formatVND(p.price)}</span>
            ${oldPrice}
          </div>
          <a href="${finalLink}" target="_blank" class="btn-buy" id="buy-btn-${p.id}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            Mua Ngay Shopee
          </a>
        </div>
      `;

      productsGrid.appendChild(card);
    });
  }
});
