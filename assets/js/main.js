document.addEventListener('DOMContentLoaded', () => {
  // 1. Mobile Navigation Drawer
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileDrawer = document.getElementById('mobile-menu-drawer');
  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener('click', () => {
      const isOpen = !mobileDrawer.classList.contains('hidden');
      mobileDrawer.classList.toggle('hidden', isOpen);
      mobileToggle.setAttribute('aria-expanded', String(!isOpen));
    });
  }

  // 1b. Smart Auto-Hide Navbar (hide on scroll down, reveal after sustained scroll up)
  const navbar = document.querySelector('nav.fixed');
  if (navbar) {
    let lastScrollY = Math.max(window.scrollY, 0);
    let upScrollDistance = 0;
    const hideStartY = 80;
    const showUpThreshold = 48;
    let ticking = false;

    const updateNavbarVisibility = () => {
      const currentY = Math.max(window.scrollY, 0);
      const delta = currentY - lastScrollY;
      const isMenuOpen = mobileDrawer && !mobileDrawer.classList.contains('hidden');

      if (isMenuOpen || currentY <= hideStartY) {
        navbar.classList.remove('nav-hidden');
        upScrollDistance = 0;
      } else if (delta > 4) {
        upScrollDistance = 0;
        navbar.classList.add('nav-hidden');
      } else if (delta < 0) {
        upScrollDistance += Math.abs(delta);
        if (upScrollDistance >= showUpThreshold) {
          navbar.classList.remove('nav-hidden');
        }
      }

      lastScrollY = currentY;
      ticking = false;
    };

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          window.requestAnimationFrame(updateNavbarVisibility);
          ticking = true;
        }
      },
      { passive: true }
    );
  }

  // 2. Scroll Reveal Observer
  const revealEls = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  // 3. Work Archive Filtering (work.html)
  const filterButtons = document.querySelectorAll('[data-filter]');
  const projectCards = document.querySelectorAll('[data-category]');
  const countEl = document.getElementById('archive-count');

  if (filterButtons.length > 0 && projectCards.length > 0) {
    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.getAttribute('data-filter');

        filterButtons.forEach((b) => {
          b.classList.remove('border-cyber-neonRed', 'text-white', 'bg-cyber-neonRed/15');
          b.classList.add('border-white/10', 'text-gray-400');
        });
        btn.classList.remove('border-white/10', 'text-gray-400');
        btn.classList.add('border-cyber-neonRed', 'text-white', 'bg-cyber-neonRed/15');

        let visibleCount = 0;
        projectCards.forEach((card) => {
          const cats = (card.getAttribute('data-category') || '').split(',');
          const match = filter === 'all' || cats.includes(filter);
          card.classList.toggle('hidden', !match);
          if (match) visibleCount++;
        });

        if (countEl) {
          countEl.textContent = String(visibleCount).padStart(2, '0');
        }
      });
    });
  }

  // 4. Case Study Switcher (project.html)
  const caseTabs = document.querySelectorAll('[data-case-tab]');
  const casePanels = document.querySelectorAll('[data-case-panel]');
  if (caseTabs.length > 0 && casePanels.length > 0) {
    const activateCase = (caseId) => {
      caseTabs.forEach((tab) => {
        const active = tab.getAttribute('data-case-tab') === caseId;
        tab.classList.toggle('border-cyber-neonRed', active);
        tab.classList.toggle('bg-cyber-neonRed/10', active);
        tab.classList.toggle('text-white', active);
        tab.classList.toggle('border-white/10', !active);
        tab.classList.toggle('text-gray-400', !active);
      });
      casePanels.forEach((panel) => {
        panel.classList.toggle('hidden', panel.getAttribute('data-case-panel') !== caseId);
      });
    };

    const params = new URLSearchParams(window.location.search);
    const initialCase = params.get('id');
    if (initialCase && document.querySelector(`[data-case-panel="${initialCase}"]`)) {
      activateCase(initialCase);
    }

    caseTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const id = tab.getAttribute('data-case-tab');
        activateCase(id);
        const url = new URL(window.location);
        url.searchParams.set('id', id);
        window.history.replaceState({}, '', url);
      });
    });
  }

  // 5. Contact Form & Transmission Terminal (contact.html)
  const contactForm = document.getElementById('comms-form');
  const scopePills = document.querySelectorAll('[data-scope-pill]');
  const scopeInput = document.getElementById('comms-scope');
  const formStatus = document.getElementById('comms-status');

  if (scopePills.length > 0 && scopeInput) {
    scopePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        scopePills.forEach((p) => {
          p.classList.remove('border-cyber-neonCyan', 'text-cyber-neonCyan', 'bg-cyber-neonCyan/10');
          p.classList.add('border-white/10', 'text-gray-400');
        });
        pill.classList.remove('border-white/10', 'text-gray-400');
        pill.classList.add('border-cyber-neonCyan', 'text-cyber-neonCyan', 'bg-cyber-neonCyan/10');
        scopeInput.value = pill.getAttribute('data-scope-pill') || 'Web Development';
      });
    });
  }

  if (contactForm && formStatus) {
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('comms-name').value.trim();
      const email = document.getElementById('comms-email').value.trim();
      const message = document.getElementById('comms-message').value.trim();

      if (!name || !email || !email.includes('@') || message.length < 10) {
        formStatus.innerHTML =
          '<span class="text-cyber-neonRed font-mono text-xs">[ERR_VALIDATION] Provide valid callsign, email, and payload (min 10 chars).</span>';
        formStatus.classList.remove('hidden');
        return;
      }

      const submitBtn = document.getElementById('comms-submit');
      if (submitBtn) submitBtn.disabled = true;

      formStatus.classList.remove('hidden');
      formStatus.innerHTML =
        '<span class="text-cyber-neonOrange font-mono text-xs animate-pulse">[TX_PENDING] Encrypting packet & routing to Sector 4...</span>';

      setTimeout(() => {
        formStatus.innerHTML =
          `<div class="border border-cyber-neonCyan/40 bg-cyber-neonCyan/10 p-4 font-mono text-xs text-cyber-neonCyan">` +
          `[ACK_200] Signal locked from <strong>${name}</strong>. Response ETA: &lt; 24h.` +
          `</div>`;
        contactForm.reset();
        if (submitBtn) submitBtn.disabled = false;
      }, 900);
    });
  }

  // 6. FAQ Accordion (contact.html)
  const faqTriggers = document.querySelectorAll('[data-faq-trigger]');
  faqTriggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const targetId = trigger.getAttribute('data-faq-trigger');
      const body = document.getElementById(targetId);
      const icon = trigger.querySelector('[data-faq-icon]');
      if (!body) return;
      const isHidden = body.classList.contains('hidden');
      body.classList.toggle('hidden', !isHidden);
      if (icon) {
        icon.style.transform = isHidden ? 'rotate(45deg)' : 'rotate(0deg)';
      }
    });
  });
});
