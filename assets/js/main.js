/* ============================================================
   WIZARD MANAUS — Landing Page JS
   ============================================================ */

(function () {
  'use strict';

  // ============ CONFIGURAÇÃO ============
  // EDITAR ESTAS CONSTANTES CONFORME SUA CONFIGURAÇÃO
  const CONFIG = {
    // Endpoint do n8n quando estiver pronto. Por enquanto, vazio = usar fallback wa.me
    // Exemplo: 'https://n8n.seudominio.com.br/webhook/wizard-leads'
    LEAD_ENDPOINT: '',

    // Número WhatsApp pra fallback (sem espaços, sem traços, com DDI 55)
    WHATSAPP_NUMBER: '5592999999999',

    // Pixel ID do Meta — também tem que substituir no <head> do index.html
    PIXEL_ID: 'SEU_PIXEL_ID',

    // Tempo máximo de espera pelo backend antes de fallback (ms)
    REQUEST_TIMEOUT: 8000,

    // Página de redirecionamento pós-envio (relativa)
    THANK_YOU_PAGE: 'obrigado.html'
  };

  // ============ DOM READY ============
  document.addEventListener('DOMContentLoaded', init);

  function init() {
    setupPhoneMask();
    setupFormHandler();
    setupSmoothScroll();
    setupCookieConsent();
    setupTrackingClicks();
    setupHeaderShadow();
  }

  // ============ MÁSCARA DE TELEFONE ============
  function setupPhoneMask() {
    const phoneInput = document.getElementById('telefone');
    if (!phoneInput) return;

    phoneInput.addEventListener('input', function (e) {
      let value = e.target.value.replace(/\D/g, '');
      if (value.length > 11) value = value.substring(0, 11);

      // Aplica máscara: (XX) XXXXX-XXXX ou (XX) XXXX-XXXX
      if (value.length > 6) {
        if (value.length === 11) {
          value = value.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
        } else {
          value = value.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3');
        }
      } else if (value.length > 2) {
        value = value.replace(/^(\d{2})(\d{0,5})$/, '($1) $2');
      } else if (value.length > 0) {
        value = value.replace(/^(\d{0,2})$/, '($1');
      }

      e.target.value = value;
    });
  }

  // ============ FORM HANDLER ============
  function setupFormHandler() {
    const form = document.getElementById('lead-form');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      // Honeypot — se preenchido, é bot
      const honeypot = form.querySelector('[name="website"]');
      if (honeypot && honeypot.value.trim() !== '') {
        // Silenciosamente "aceita" pra bot pensar que funcionou
        showSuccess(form);
        return;
      }

      // Validação manual (mais customizável que browser default)
      if (!validateForm(form)) return;

      const formData = collectFormData(form);
      const submitBtn = form.querySelector('.lead-form__submit');
      setLoading(submitBtn, true);

      try {
        // Tenta enviar pro endpoint configurado
        if (CONFIG.LEAD_ENDPOINT) {
          await sendLeadToEndpoint(formData);
        }

        // Sempre dispara o evento Lead no Pixel (independente do endpoint)
        trackLeadEvent(formData);

        // Sempre abre o WhatsApp ao final — garante captura mesmo se endpoint falhar
        // E é UX desejada: pessoa preenche e já cai na conversa
        redirectToWhatsApp(formData);

      } catch (err) {
        console.warn('Erro ao enviar lead:', err);
        // Mesmo com erro, tenta o WhatsApp pra não perder o lead
        trackLeadEvent(formData);
        redirectToWhatsApp(formData);
      } finally {
        setLoading(submitBtn, false);
      }
    });

    // Limpar erro ao começar a digitar
    form.querySelectorAll('input, select').forEach(field => {
      field.addEventListener('input', () => field.classList.remove('error'));
      field.addEventListener('change', () => field.classList.remove('error'));
    });
  }

  function validateForm(form) {
    let isValid = true;
    const required = ['nome', 'telefone', 'email', 'idade'];

    required.forEach(name => {
      const field = form.querySelector(`[name="${name}"]`);
      if (!field) return;

      let valid = field.value.trim() !== '';

      if (name === 'nome') valid = valid && field.value.trim().length >= 3;
      if (name === 'telefone') {
        const digits = field.value.replace(/\D/g, '');
        valid = valid && digits.length >= 10;
      }
      if (name === 'email') {
        const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        valid = valid && re.test(field.value);
      }

      if (!valid) {
        field.classList.add('error');
        isValid = false;
      }
    });

    if (!isValid) {
      // Foca no primeiro campo com erro
      const firstError = form.querySelector('.error');
      if (firstError) firstError.focus();
    }

    return isValid;
  }

  function collectFormData(form) {
    const data = {
      nome: form.nome.value.trim(),
      telefone: form.telefone.value.trim(),
      telefone_digits: form.telefone.value.replace(/\D/g, ''),
      email: form.email.value.trim(),
      idade: form.idade.value,
      quando: form.quando.value || 'nao_informado',
      origem: 'landing_page',
      utm_source: getUrlParam('utm_source') || 'direct',
      utm_medium: getUrlParam('utm_medium') || 'organic',
      utm_campaign: getUrlParam('utm_campaign') || '',
      utm_content: getUrlParam('utm_content') || '',
      utm_term: getUrlParam('utm_term') || '',
      timestamp: new Date().toISOString(),
      page_url: window.location.href,
      user_agent: navigator.userAgent
    };

    return data;
  }

  function sendLeadToEndpoint(data) {
    return new Promise((resolve, reject) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT);

      fetch(CONFIG.LEAD_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: controller.signal
      })
        .then(response => {
          clearTimeout(timeout);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          resolve();
        })
        .catch(err => {
          clearTimeout(timeout);
          reject(err);
        });
    });
  }

  function redirectToWhatsApp(data) {
    // Monta a mensagem que cai no seu WhatsApp como ficha pré-formatada
    const idadeLabels = {
      '3-5': 'Tots (3-5 anos)',
      '6-9': 'Kids (6-9 anos)',
      '10-12': 'Pre-Teens (10-12 anos)',
      '13-17': 'Teens (13-17 anos)',
      '18+': 'Adultos (18+)',
      'multiplos': 'Múltiplos filhos'
    };

    const quandoLabels = {
      'imediato': 'Imediatamente',
      '30dias': 'Próximos 30 dias',
      '90dias': 'Próximos 90 dias',
      'pesquisando': 'Apenas pesquisando',
      'nao_informado': 'Não informado'
    };

    const message = [
      `🎯 *Nova ficha de lead — Landing Page*`,
      ``,
      `👤 *Nome:* ${data.nome}`,
      `📱 *WhatsApp:* ${data.telefone}`,
      `📧 *Email:* ${data.email}`,
      `🎓 *Faixa etária:* ${idadeLabels[data.idade] || data.idade}`,
      `⏰ *Quando começar:* ${quandoLabels[data.quando] || data.quando}`,
      ``,
      `📊 *Origem:* ${data.utm_source} / ${data.utm_medium}`,
      data.utm_campaign ? `🎯 *Campanha:* ${data.utm_campaign}` : null,
      ``,
      `_Lead enviado em ${formatDateBR(data.timestamp)}_`
    ].filter(Boolean).join('\n');

    const encoded = encodeURIComponent(message);
    const url = `https://wa.me/${CONFIG.WHATSAPP_NUMBER}?text=${encoded}`;

    // Salva no localStorage como backup (caso o WhatsApp não abra por algum motivo)
    try {
      const leads = JSON.parse(localStorage.getItem('wizard_leads_backup') || '[]');
      leads.push(data);
      localStorage.setItem('wizard_leads_backup', JSON.stringify(leads.slice(-50)));
    } catch (e) { /* ignora */ }

    // Abre WhatsApp em nova aba (não bloqueia popup em mobile)
    window.location.href = url;

    // Fallback: redireciona pra página de obrigado depois de 1.5s
    setTimeout(() => {
      window.location.href = CONFIG.THANK_YOU_PAGE;
    }, 1500);
  }

  function showSuccess(form) {
    form.innerHTML = `
      <div style="text-align:center;padding:2rem 0;">
        <div style="font-size:3rem;margin-bottom:1rem;">✓</div>
        <h3 style="color:var(--navy);margin-bottom:1rem;">Recebemos seus dados!</h3>
        <p style="color:var(--gray-700);">Em breve um consultor entra em contato.</p>
      </div>
    `;
  }

  function setLoading(btn, isLoading) {
    if (!btn) return;
    btn.disabled = isLoading;
    const text = btn.querySelector('.lead-form__submit-text');
    const loading = btn.querySelector('.lead-form__submit-loading');
    if (text) text.hidden = isLoading;
    if (loading) loading.hidden = !isLoading;
  }

  // ============ TRACKING ============
  function trackLeadEvent(data) {
    if (typeof fbq === 'function') {
      fbq('track', 'Lead', {
        content_name: 'Aula experimental gratuita',
        content_category: data.idade,
        value: 1,
        currency: 'BRL'
      });
    }
  }

  function setupTrackingClicks() {
    document.querySelectorAll('[data-track]').forEach(el => {
      el.addEventListener('click', function () {
        const event = this.getAttribute('data-track');

        if (typeof fbq === 'function') {
          if (event === 'whatsapp_float') {
            fbq('track', 'Contact');
          } else {
            fbq('trackCustom', event);
          }
        }
      });
    });
  }

  // ============ SMOOTH SCROLL ============
  function setupSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', function (e) {
        const href = this.getAttribute('href');
        if (href === '#' || href.length < 2) return;

        const target = document.querySelector(href);
        if (!target) return;

        e.preventDefault();
        const headerHeight = document.querySelector('.header')?.offsetHeight || 0;
        const offset = target.offsetTop - headerHeight - 16;

        window.scrollTo({ top: offset, behavior: 'smooth' });
      });
    });
  }

  // ============ COOKIE CONSENT ============
  function setupCookieConsent() {
    const consent = document.getElementById('cookie-consent');
    const accept = document.getElementById('cookie-accept');
    if (!consent || !accept) return;

    if (!getCookie('wizard_consent')) {
      setTimeout(() => { consent.hidden = false; }, 2000);
    }

    accept.addEventListener('click', function () {
      setCookie('wizard_consent', '1', 365);
      consent.hidden = true;
    });
  }

  // ============ HEADER SHADOW ON SCROLL ============
  function setupHeaderShadow() {
    const header = document.querySelector('.header');
    if (!header) return;

    let lastScroll = 0;
    window.addEventListener('scroll', () => {
      const current = window.scrollY;
      if (current > 10) {
        header.style.boxShadow = '0 2px 12px rgba(2, 17, 103, 0.08)';
      } else {
        header.style.boxShadow = 'none';
      }
      lastScroll = current;
    }, { passive: true });
  }

  // ============ HELPERS ============
  function getUrlParam(name) {
    const params = new URLSearchParams(window.location.search);
    return params.get(name);
  }

  function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
    return null;
  }

  function setCookie(name, value, days) {
    const expires = new Date();
    expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000);
    document.cookie = `${name}=${value};expires=${expires.toUTCString()};path=/;SameSite=Lax`;
  }

  function formatDateBR(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleString('pt-BR', { timeZone: 'America/Manaus' });
    } catch (e) {
      return iso;
    }
  }

})();
