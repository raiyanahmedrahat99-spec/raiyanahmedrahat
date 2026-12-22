document.addEventListener('DOMContentLoaded', () => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // -------------------------------------------------------------------------
    // 1. Header Scroll State, Scroll Progress & Back to Top
    // -------------------------------------------------------------------------
    const header = document.getElementById('site-header');
    const scrollProgress = document.getElementById('scroll-progress');
    const backToTopBtn = document.getElementById('back-to-top');

    function handleScroll() {
        const scrollY = window.scrollY;

        if (header) {
            header.classList.toggle('is-scrolled', scrollY > 16);
        }

        if (scrollProgress) {
            const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            const percent = docHeight > 0 ? Math.min(100, Math.max(0, (scrollY / docHeight) * 100)) : 0;
            scrollProgress.style.width = `${percent}%`;
        }

        if (backToTopBtn) {
            backToTopBtn.classList.toggle('is-visible', scrollY > 500);
        }
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    if (backToTopBtn) {
        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: prefersReducedMotion ? 'auto' : 'smooth'
            });
        });
    }

    // -------------------------------------------------------------------------
    // 2. Mobile Navigation Menu (Accessible)
    // -------------------------------------------------------------------------
    const mobileToggle = document.getElementById('mobile-menu-toggle');
    const navLinksContainer = document.getElementById('nav-links');
    const navLinks = document.querySelectorAll('.nav-link');

    function setMenuOpen(open) {
        if (!navLinksContainer || !mobileToggle) return;
        navLinksContainer.classList.toggle('is-open', open);
        mobileToggle.setAttribute('aria-expanded', String(open));
        const icon = mobileToggle.querySelector('i');
        if (icon) {
            icon.classList.toggle('fa-bars', !open);
            icon.classList.toggle('fa-times', open);
        }
    }

    if (mobileToggle && navLinksContainer) {
        mobileToggle.addEventListener('click', () => {
            const isOpen = navLinksContainer.classList.contains('is-open');
            setMenuOpen(!isOpen);
        });

        navLinks.forEach((link) => {
            link.addEventListener('click', () => setMenuOpen(false));
        });

        document.addEventListener('click', (event) => {
            if (
                navLinksContainer.classList.contains('is-open') &&
                !navLinksContainer.contains(event.target) &&
                !mobileToggle.contains(event.target)
            ) {
                setMenuOpen(false);
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && navLinksContainer.classList.contains('is-open')) {
                setMenuOpen(false);
                mobileToggle.focus();
            }
        });
    }

    // -------------------------------------------------------------------------
    // 3. Active Navigation Link on Scroll
    // -------------------------------------------------------------------------
    const sections = document.querySelectorAll('main section[id]');
    if (sections.length && navLinks.length && 'IntersectionObserver' in window) {
        const sectionObserver = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const id = entry.target.getAttribute('id');
                    navLinks.forEach((link) => {
                        link.classList.toggle('is-active', link.getAttribute('href') === `#${id}`);
                    });
                });
            },
            {
                rootMargin: '-25% 0px -60% 0px',
                threshold: 0
            }
        );

        sections.forEach((section) => sectionObserver.observe(section));
    }

    // -------------------------------------------------------------------------
    // 4. Site-Wide Coordinated Scroll Reveal System
    // -------------------------------------------------------------------------
    document.querySelectorAll('.skills-grid .skill-group').forEach((group, index) => {
        group.style.setProperty('--reveal-delay', `${index * 70}ms`);
    });

    const staggerGroups = document.querySelectorAll('#projects-grid, .ventures-stack, .timeline, .about-facts, .contact-channels');
    staggerGroups.forEach((group) => {
        const items = group.querySelectorAll('.reveal, .fact-row, .contact-channel');
        items.forEach((item, index) => {
            if (!item.classList.contains('reveal')) item.classList.add('reveal');
            item.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 85}ms`);
        });
    });

    const revealObserver =
        !prefersReducedMotion && 'IntersectionObserver' in window
            ? new IntersectionObserver(
                  (entries, observer) => {
                      entries.forEach((entry) => {
                          if (!entry.isIntersecting) return;
                          entry.target.classList.add('is-visible');
                          observer.unobserve(entry.target);
                      });
                  },
                  {
                      threshold: 0.12,
                      rootMargin: '0px 0px -48px 0px'
                  }
              )
            : null;

    function observeReveals(root = document) {
        const elements = root.querySelectorAll('.reveal, .reveal-mask, .reveal-line');
        elements.forEach((el) => {
            if (revealObserver) {
                revealObserver.observe(el);
            } else {
                el.classList.add('is-visible');
            }
        });
    }

    observeReveals();

    // -------------------------------------------------------------------------
    // 5. Toast Notifications
    // -------------------------------------------------------------------------
    function showToast({ title, message, type = 'success', duration = 5500 }) {
        let container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast toast--${type}`;

        let iconClass = 'fas fa-circle-info';
        if (type === 'success') iconClass = 'fas fa-check-circle';
        else if (type === 'warning') iconClass = 'fas fa-triangle-exclamation';
        else if (type === 'error') iconClass = 'fas fa-circle-exclamation';

        const icon = document.createElement('div');
        icon.className = 'toast-icon';
        icon.innerHTML = `<i class="${iconClass}" aria-hidden="true"></i>`;

        const body = document.createElement('div');
        body.className = 'toast-body';

        const titleEl = document.createElement('div');
        titleEl.className = 'toast-title';
        titleEl.textContent = title || 'Notification';

        const messageEl = document.createElement('div');
        messageEl.className = 'toast-message';
        messageEl.textContent = message || '';

        body.appendChild(titleEl);
        body.appendChild(messageEl);

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'toast-close';
        closeBtn.setAttribute('aria-label', 'Dismiss notification');
        closeBtn.innerHTML = '<i class="fas fa-times" aria-hidden="true"></i>';

        toast.appendChild(icon);
        toast.appendChild(body);
        toast.appendChild(closeBtn);
        container.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add('is-visible'));

        const dismiss = () => {
            clearTimeout(timer);
            toast.classList.remove('is-visible');
            setTimeout(() => toast.remove(), 260);
        };

        const timer = setTimeout(dismiss, duration);
        closeBtn.addEventListener('click', dismiss);
    }

    // -------------------------------------------------------------------------
    // 6. Project Filtering
    // -------------------------------------------------------------------------
    const projectFilterButtons = document.querySelectorAll('[data-project-filter]');
    const projectCards = document.querySelectorAll('#projects-grid .project-card');

    projectFilterButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const filter = btn.getAttribute('data-project-filter');
            projectFilterButtons.forEach((b) => b.classList.toggle('is-active', b === btn));

            projectCards.forEach((card) => {
                const match = filter === 'all' || card.getAttribute('data-category') === filter;
                card.style.display = match ? '' : 'none';
            });
        });
    });

    // -------------------------------------------------------------------------
    // 7. Verified Certificates Data (17 PDFs inspected directly from disk)
    // -------------------------------------------------------------------------
    const certificatesData = [
        {
            title: 'Junior Cybersecurity Analyst Career Path Exam',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: '555de054-f036-4b0d-897b-6a0a909d23b2',
            file: 'assets/certificates/Junior_Cybersecurity_Analyst_Career_Path_certificate_raiyanahmedrahat99-gmail-com_555de054-f036-4b0d-897b-6a0a909d23b2.pdf'
        },
        {
            title: 'Cyber Threat Management',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: '12e6d247-ea6c-48e0-9a48-1e5e37946186',
            file: 'assets/certificates/Cyber_Threat_Management_certificate_raiyanahmedrahat99-gmail-com_12e6d247-ea6c-48e0-9a48-1e5e37946186.pdf'
        },
        {
            title: 'Network Defense',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: 'fd1877a6-92b0-42d2-947f-a923ea16dbc3',
            file: 'assets/certificates/Network_Defense_certificate_raiyanahmedrahat99-gmail-com_fd1877a6-92b0-42d2-947f-a923ea16dbc3.pdf'
        },
        {
            title: 'Endpoint Security',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: 'a600c760-7792-4348-956e-2b70d2f28401',
            file: 'assets/certificates/Endpoint_Security_certificate_raiyanahmedrahat99-gmail-com_a600c760-7792-4348-956e-2b70d2f28401.pdf'
        },
        {
            title: 'Introduction to Cybersecurity',
            issuer: 'Cisco Networking Academy',
            date: '13 Jun 2026',
            credentialId: 'd87cc8b9-2114-48fc-b20e-0c8ac5d8e2c4',
            file: 'assets/certificates/Introduction_to_Cybersecurity_certificate_raiyanahmedrahat99-gmail-com_d87cc8b9-2114-48fc-b20e-0c8ac5d8e2c4.pdf'
        },
        {
            title: 'Networking Basics',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: 'a7fb9e4e-79fc-4994-a829-cefb8ec9525b',
            file: 'assets/certificates/Networking_Basics_certificate_raiyanahmedrahat99-gmail-com_a7fb9e4e-79fc-4994-a829-cefb8ec9525b.pdf'
        },
        {
            title: 'Networking Devices and Initial Configuration',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: 'af847d06-c325-49eb-abef-6b72b98b3fb1',
            file: 'assets/certificates/Networking_Devices_and_Initial_Configuration_certificate_raiyanahmedrahat99-gmail-com_af847d06-c325-49eb-abef-6b72b98b3fb1.pdf'
        },
        {
            title: 'Security and Connectivity Support',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: '86171341-6659-4f26-8200-f06da125e1f3',
            file: 'assets/certificates/Security_and_Connectivity_Support_certificate_raiyanahmedrahat99-gmail-com_86171341-6659-4f26-8200-f06da125e1f3.pdf'
        },
        {
            title: 'Python Essentials 1',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: '83f9e072-75b2-491b-96a8-502eb938b08c',
            file: 'assets/certificates/Python_Essentials_1_certificate_raiyanahmedrahat99-gmail-com_83f9e072-75b2-491b-96a8-502eb938b08c.pdf'
        },
        {
            title: 'Data Science Essentials with Python',
            issuer: 'Cisco Networking Academy',
            date: '14 Jun 2026',
            credentialId: '81619de1-ae70-4012-b93b-cdb7e49699c1',
            file: 'assets/certificates/Data_Science_Essentials_with_Python_certificate_raiyanahmedrahat99-gmail-com_81619de1-ae70-4012-b93b-cdb7e49699c1.pdf'
        },
        {
            title: 'CS302: Software Engineering',
            issuer: 'Saylor University',
            date: 'June 14, 2026',
            credentialId: '3886544765RR',
            file: 'assets/certificates/Software engineer certificate.pdf'
        },
        {
            title: 'CS406: Information Security',
            issuer: 'Saylor University',
            date: 'June 14, 2026',
            credentialId: '7093379014RR',
            file: 'assets/certificates/IT Security Saylor University.pdf'
        },
        {
            title: 'CS205: Building with Artificial Intelligence',
            issuer: 'Saylor University',
            date: 'June 20, 2026',
            credentialId: '8940113359RR',
            file: 'assets/certificates/Building with Artificial Intelligence.pdf'
        },
        {
            title: 'PRDV430: AI for Business Applications',
            issuer: 'Saylor University',
            date: 'June 20, 2026',
            credentialId: '5054009013RR',
            file: 'assets/certificates/AI for Business Applications.pdf'
        },
        {
            title: 'PRDV222: Historical and Globalization Influences on Management',
            issuer: 'Saylor University',
            date: 'June 20, 2026',
            credentialId: '1872761738RR',
            file: 'assets/certificates/Historical Development and Globalization.pdf'
        },
        {
            title: 'Vulnerability Management Detection and Response',
            issuer: 'Qualys',
            date: '6/16/2026',
            credentialId: null,
            file: 'assets/certificates/Diplo Qualy.pdf'
        },
        {
            title: 'Cyber Hygiene — Training Completion Certificate',
            issuer: 'The Asia Foundation & SAJIDA Foundation',
            date: '13 June 2026',
            credentialId: null,
            file: 'assets/certificates/raiyan_ahmed_rahat_cyber_hygiene_123591_copy.pdf'
        }
    ];

    const certGrid = document.getElementById('cert-grid');
    const certFilterButtons = document.querySelectorAll('[data-cert-filter]');

    function encodeAssetUrl(relativePath) {
        return relativePath.split('/').map(encodeURIComponent).join('/');
    }

    function renderCertificates(filter = 'all') {
        if (!certGrid) return;
        certGrid.innerHTML = '';

        const filtered =
            filter === 'all'
                ? certificatesData
                : certificatesData.filter((cert) => cert.issuer === filter);

        filtered.forEach((cert) => {
            const safeUrl = encodeAssetUrl(cert.file);

            const card = document.createElement('article');
            card.className = 'cert-card cert-card--animated';
            card.style.setProperty('--cert-delay', `${Math.min(filtered.indexOf(cert), 8) * 55}ms`);

            const top = document.createElement('div');

            const headerRow = document.createElement('div');
            headerRow.className = 'cert-header';

            const issuerEl = document.createElement('span');
            issuerEl.className = 'cert-issuer';
            issuerEl.textContent = cert.issuer;

            const dateEl = document.createElement('span');
            dateEl.className = 'cert-date';
            dateEl.textContent = cert.date;

            headerRow.appendChild(issuerEl);
            headerRow.appendChild(dateEl);

            const titleEl = document.createElement('h3');
            titleEl.className = 'cert-title';
            titleEl.textContent = cert.title;

            top.appendChild(headerRow);
            top.appendChild(titleEl);

            if (cert.credentialId) {
                const idEl = document.createElement('p');
                idEl.className = 'cert-id';
                idEl.textContent = `ID: ${cert.credentialId}`;
                top.appendChild(idEl);
            }

            const actions = document.createElement('div');
            actions.className = 'cert-actions';

            const viewBtn = document.createElement('button');
            viewBtn.type = 'button';
            viewBtn.className = 'btn btn-secondary btn-sm';
            viewBtn.textContent = 'View Certificate';
            viewBtn.addEventListener('click', () => openPdfModal(cert, safeUrl));

            const openLink = document.createElement('a');
            openLink.href = safeUrl;
            openLink.target = '_blank';
            openLink.rel = 'noopener noreferrer';
            openLink.className = 'btn btn-ghost btn-sm';
            openLink.setAttribute('aria-label', `Open ${cert.title} PDF in a new tab`);
            openLink.innerHTML = '<i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i>';

            actions.appendChild(viewBtn);
            actions.appendChild(openLink);

            card.appendChild(top);
            card.appendChild(actions);
            certGrid.appendChild(card);
        });
    }

    if (certGrid) {
        renderCertificates('all');
    }

    certFilterButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const filter = btn.getAttribute('data-cert-filter');
            certFilterButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
            renderCertificates(filter);
        });
    });

    // -------------------------------------------------------------------------
    // 8. Native Browser PDF Preview Modal
    // -------------------------------------------------------------------------
    const pdfModal = document.getElementById('pdf-modal');
    const pdfModalTitle = document.getElementById('pdf-modal-title');
    const pdfModalSubtitle = document.getElementById('pdf-modal-subtitle');
    const pdfFrame = document.getElementById('pdf-frame');
    const pdfOpenOriginal = document.getElementById('pdf-open-original');
    const pdfModalClose = document.getElementById('pdf-modal-close');
    let lastFocusedElement = null;

    function openPdfModal(cert, safeUrl) {
        if (!pdfModal || !pdfFrame) return;
        lastFocusedElement = document.activeElement;

        pdfModalTitle.textContent = cert.title;
        pdfModalSubtitle.textContent = cert.credentialId
            ? `${cert.issuer} · ${cert.date} · ID: ${cert.credentialId}`
            : `${cert.issuer} · ${cert.date}`;
        pdfOpenOriginal.href = safeUrl;
        pdfFrame.src = safeUrl;

        pdfModal.hidden = false;
        document.body.style.overflow = 'hidden';
        requestAnimationFrame(() => pdfModal.classList.add('is-open'));
        if (pdfModalClose) pdfModalClose.focus();
    }

    function closePdfModal() {
        if (!pdfModal || !pdfFrame) return;
        pdfModal.classList.remove('is-open');
        document.body.style.overflow = '';
        setTimeout(() => {
            pdfModal.hidden = true;
            pdfFrame.src = 'about:blank';
            if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
                lastFocusedElement.focus();
            }
        }, 260);
    }

    if (pdfModalClose) {
        pdfModalClose.addEventListener('click', closePdfModal);
    }

    if (pdfModal) {
        pdfModal.addEventListener('click', (event) => {
            if (event.target === pdfModal) closePdfModal();
        });
    }

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && pdfModal && pdfModal.classList.contains('is-open')) {
            closePdfModal();
        }
    });

    // -------------------------------------------------------------------------
    // 9. Contact Form Submission (Preserves /api/contact SMS Gateway Flow)
    // -------------------------------------------------------------------------
    const contactForm = document.getElementById('contact-form');
    const submitBtn = document.getElementById('contact-submit-btn');
    const formFeedback = document.getElementById('form-feedback');

    function setFormFeedback(message, variant = 'success') {
        if (!formFeedback) return;
        formFeedback.textContent = message;
        formFeedback.className = 'form-feedback';
        if (variant === 'warning') formFeedback.classList.add('form-feedback--warning');
        if (variant === 'error') formFeedback.classList.add('form-feedback--error');
        formFeedback.style.display = 'flex';
    }

    function setSubmitLoading(loading) {
        if (!submitBtn) return;
        submitBtn.disabled = loading;
        const textSpan = submitBtn.querySelector('.btn-text');
        const loadingSpan = submitBtn.querySelector('.btn-loading');
        if (textSpan) textSpan.style.display = loading ? 'none' : 'inline-flex';
        if (loadingSpan) loadingSpan.style.display = loading ? 'inline-flex' : 'none';
    }

    if (contactForm) {
        const websiteField = document.getElementById('website');
        const nameField = document.getElementById('name');
        const phoneField = document.getElementById('phone');
        const emailField = document.getElementById('email');
        const subjectField = document.getElementById('subject');
        const messageField = document.getElementById('message');
        let isSubmitting = false;

        const fields = [nameField, phoneField, emailField, subjectField, messageField];
        fields.forEach((field) => {
            if (!field) return;
            field.addEventListener('input', () => {
                field.classList.remove('is-invalid');
                field.removeAttribute('aria-invalid');
            });
        });

        const validatePhone = (value) => {
            const cleaned = value.replace(/[\s\-()]/g, '');
            return /^\+?[0-9]{8,16}$/.test(cleaned);
        };

        const validateEmail = (value) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

        contactForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (isSubmitting) return;
            if (formFeedback) formFeedback.style.display = 'none';

            const website = websiteField ? websiteField.value.trim() : '';
            const name = nameField ? nameField.value.trim() : '';
            const phone = phoneField ? phoneField.value.trim() : '';
            const email = emailField ? emailField.value.trim() : '';
            const subject = subjectField ? subjectField.value.trim() : '';
            const message = messageField ? messageField.value.trim() : '';

            let hasError = false;
            const markInvalid = (el) => {
                if (!el) return;
                el.classList.add('is-invalid');
                el.setAttribute('aria-invalid', 'true');
                hasError = true;
            };

            if (!name || name.length < 2 || name.length > 100) markInvalid(nameField);
            if (!validatePhone(phone)) markInvalid(phoneField);
            if (!validateEmail(email)) markInvalid(emailField);
            if (!subject || subject.length < 2 || subject.length > 150) markInvalid(subjectField);
            if (!message || message.length < 5 || message.length > 3000) markInvalid(messageField);

            if (hasError) {
                setFormFeedback('Please complete all required fields with valid details (message: 5–3,000 characters).', 'error');
                return;
            }

            isSubmitting = true;
            setSubmitLoading(true);

            try {
                const response = await fetch('/api/contact', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, phone, email, subject, message, website })
                });

                const data = await response.json().catch(() => null);

                if (response.ok && data && data.success) {
                    if (data.smsStatus === 'gateway_warning') {
                        const warnMsg = data.warning || 'Inquiry received, but the SMS gateway reported a delivery warning.';
                        setFormFeedback(warnMsg, 'warning');
                        showToast({ type: 'warning', title: 'Inquiry Received', message: warnMsg });
                    } else {
                        const okMsg = data.message || 'Your message has been received and a confirmation SMS has been dispatched.';
                        setFormFeedback(okMsg, 'success');
                        showToast({ type: 'success', title: 'Message Sent', message: okMsg });
                    }
                    contactForm.reset();
                } else {
                    const errMsg = (data && data.error) || 'Failed to submit your message. Please try again.';
                    setFormFeedback(errMsg, 'error');
                    showToast({ type: 'error', title: 'Submission Failed', message: errMsg });
                }
            } catch (error) {
                console.error('Contact submission error:', error);
                const netMsg = 'Unable to reach the contact endpoint right now. Please try emailing email@raiyan.com directly.';
                setFormFeedback(netMsg, 'error');
                showToast({ type: 'error', title: 'Connection Error', message: netMsg });
            } finally {
                isSubmitting = false;
                setSubmitLoading(false);
            }
        });
    }
});
