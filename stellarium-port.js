/*
 * Small JavaScript port of parts of Stellarium (https://stellarium.org), used to draw
 * a night sky for a given sky brightness in mag/arcsec².
 *
 * Ported from Stellarium source files (GPL-2.0-or-later):
 *   src/core/StelToneReproducer.cpp   (c) 2003 Fabien Chereau - eye adaptation / tone mapping
 *   src/core/StelSkyDrawer.cpp        (c) 2007 Fabien Chereau - star size/brightness, limit magnitude, B-V colours
 *   src/core/StelCore.hpp/.cpp        - mag/arcsec² <-> cd/m², NELM and Bortle conversions
 *   src/core/modules/Skybright.cpp    (c) 2004 Fabien Chereau, after B. Schaefer - natural night sky brightness
 *   src/core/modules/MilkyWay.cpp     (c) 2002 Fabien Chereau - Milky Way brightness vs light pollution
 *   src/core/modules/AtmospherePreetham.cpp - light pollution added to sky luminance
 * This file is therefore also distributed under the GNU GPL, version 2 or later.
 */
const Stel = (() => {
  const PI = Math.PI;
  // ---------- StelCore conversions
  const mpsasToLuminance = m => 10.8e4 * Math.pow(10, -0.4 * m);
  const luminanceToMPSAS = cd => Math.log10(cd / 10.8e4) / -0.4;
  const luminanceToNELM = L => 8.32 - 2.17147240951626 * Math.log(1 + 88.5588612190873 * Math.sqrt(L));
  const nelmToBortle = n => n < 4 ? 9 : n < 4.5 ? 8 : n < 5 ? 7 : n < 5.5 ? 6 : n < 6 ? 5 : n < 6.5 ? 4 : n < 7 ? 3 : n < 7.5 ? 2 : 1;

  // ---------- StelToneReproducer
  class Eye {
    constructor() {
      this.oneOverMaxdL = 1 / 100; this.lnOneOverMaxdL = Math.log(1 / 100); this.oneOverGamma = 1 / 2.2222;
      this.setInputScale(1); this.setDisplayAdaptationLuminance(50); this.setWorldAdaptationLuminance(40000);
    }
    setInputScale(s) { this.inputScale = s; this.lnInputScale = Math.log(s); }
    setDisplayAdaptationLuminance(L) { const l = Math.log10(L); this.alphaDa = 0.4 * l + 1.619; this.betaDa = -0.4 * l * l + 0.218 * l + 6.1642; this._upd(); }
    setWorldAdaptationLuminance(L) { this.Lwa = L; const l = Math.log10(L); this.alphaWa = 0.4 * l + 1.619; this.betaWa = -0.4 * l * l + 0.218 * l + 6.1642; this._upd(); }
    _upd() {
      if (this.alphaDa === undefined || this.alphaWa === undefined) return;
      this.alphaWaOverAlphaDa = this.alphaWa / this.alphaDa;
      this.term2 = Math.pow(10, (this.betaWa - this.betaDa) / this.alphaDa) / (PI * 0.0001);
      this.lnTerm2 = Math.log(this.term2);
      this.term2TimesOneOverMaxdL = this.term2 * this.oneOverMaxdL;
      this.term2TimesOneOverMaxdLpOneOverGamma = Math.pow(this.term2TimesOneOverMaxdL, this.oneOverGamma);
    }
    adaptLuminanceScaled(L) { return Math.pow(this.inputScale * L * PI * 0.0001, this.alphaWaOverAlphaDa) * this.term2 * this.oneOverMaxdL; }
    adaptLuminanceScaledLn(lnL, p = 0.5) {
      return Math.exp(((this.lnInputScale + lnL + Math.log(PI * 1e-4)) * this.alphaWaOverAlphaDa + this.lnTerm2 + this.lnOneOverMaxdL) * p);
    }
    // xyY (Y in cd/m²) -> linear display RGB, as StelToneReproducer::xyYToRGB
    xyYToRGB(x, y, Y) {
      if (Y <= 0.01) {
        Y *= 0.5121445;
        Y = Math.pow(Y * PI * 0.0001, this.alphaWaOverAlphaDa * this.oneOverGamma) * this.term2TimesOneOverMaxdLpOneOverGamma;
        return [0.787077 * Y, 0.9898434 * Y, 1.9256125 * Y];
      }
      if (Y < 3.9810717055349722) {
        const op = (Math.log10(Y) + 2) / 2.6, s = op * op * (3 - 2 * op);
        x = (1 - s) * 0.25 + s * x; y = (1 - s) * 0.25 + s * y;
        const V = Y * (1.33 * (1 + y / x + x * (1 - x - y)) - 1.68);
        Y = 0.4468 * (1 - s) * V + s * Y;
      }
      Y = Math.pow(Y * PI * 0.0001, this.alphaWaOverAlphaDa * this.oneOverGamma) * this.term2TimesOneOverMaxdLpOneOverGamma;
      const X = x * Y / y, Z = (1 - x - y) * Y / y;
      return [3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z, 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z];
    }
  }

  // ---------- StelSkyDrawer (star size and brightness)
  const EYE_RESOLUTION = 0.25, MAX_LINEAR_RADIUS = 8;
  class SkyDrawer {
    constructor() { this.eye = new Eye(); this.starLinearScale = Math.pow(35 * 2 * 1, 1.4 * 0.5 * 1); this.extinctionK = 0.13; }
    // as StelSkyDrawer::update(), with the light pollution luminance in cd/m² and the field of view in degrees
    update(lightPollutionLuminance, fov) {
      this.lp = lightPollutionLuminance;
      const nelm = luminanceToNELM(lightPollutionLuminance);
      const inScale = 3.3541 * Math.exp(-0.404 * (16.5 - 2 * nelm));
      const powFactor = Math.pow(60 / Math.max(0.7, fov), 0.8);
      this.eye.setInputScale(inScale * powFactor);
      this.lnfovFactor = Math.log(1 / 50 * 2025000 * 60 * 60 / (fov * fov) / (EYE_RESOLUTION * EYE_RESOLUTION) / powFactor / 1.4);
      this.limitMagnitude = this.computeLimitMagnitude();
    }
    pointSourceMagToLnLuminance(mag) { return -0.92103 * (mag + 12.12331) + this.lnfovFactor; }
    surfaceBrightnessToLuminance(sb) { return 2 * 2025000 * Math.exp(-0.92103 * (sb + 12.12331)) / (1 / 60 * 1 / 60); }
    computeRCMag(mag) {
      let radius = this.eye.adaptLuminanceScaledLn(this.pointSourceMagToLnLuminance(mag), 1.4 * 0.5) * this.starLinearScale, lum;
      if (radius < 0.3) return null;
      if (radius < 1.2) { lum = radius * radius * radius / 1.728; if (lum < 0.05) return null; radius = 1.2; }
      else { lum = 1; if (radius > MAX_LINEAR_RADIUS) radius = MAX_LINEAR_RADIUS + Math.sqrt(1 + radius - MAX_LINEAR_RADIUS) - 1; }
      return { radius, lum };
    }
    computeLimitMagnitude() {
      let a = -26, b = 30, lim = 0, safety = 0;
      while (Math.abs(lim - a) > 0.05) {
        const r = this.computeRCMag(lim), t = lim;
        if (!r) { lim = (a + lim) * 0.5; b = t; } else { lim = (b + lim) * 0.5; a = t; }
        if (++safety > 20) { lim = -99; break; }
      }
      return lim;
    }
    // Extinction::airmass and forward(): extra magnitudes at a given cos(zenith distance)
    airmass(cosZ) { return cosZ <= 0 ? 40 : 1 / (cosZ + 0.025 * Math.exp(-11 * cosZ)); }
    extinctionMag(cosZ) { return this.extinctionK * this.airmass(cosZ); }
  }

  // ---------- Skybright (Schaefer's sky brightness, natural part)
  class Skybright {
    setDate(year, month, moonMag = 100) { this.magMoon = moonMag; this.RA = (month - 3) * 0.52359878; this.bNightTerm = 1.0e-13 + 0.3e-13 * Math.cos(0.57118 * (year - 1992)); }
    setLocation(lat, alt, T, RH) {
      const sl = (lat >= 0) * 2 - 1;
      const KR = 0.1066 * Math.exp(-alt / 8200);
      const KA = 0.1 * Math.exp(-alt / 1500) * Math.pow(1 - 0.32 / Math.log(RH / 100), 1.33) * (1 + 0.33 * sl * Math.sin(this.RA));
      const KO = 0.031 * Math.exp(-alt / 8200) * (3 + 0.4 * (lat * Math.cos(this.RA) - Math.cos(3 * lat))) / 3;
      const KW = 0.031 * 0.94 * (RH / 100) * Math.exp(T / 15) * Math.exp(-alt / 8200);
      this.K = KR + KA + KO + KW;
    }
    setSunMoon(cosMoonZ, cosSunZ) {
      this.airMassMoon = cosMoonZ < 0 ? 40 : 1 / (cosMoonZ + 0.025 * Math.exp(-11 * cosMoonZ));
      this.airMassSun = cosSunZ < 0 ? 40 : 1 / (cosSunZ + 0.025 * Math.exp(-11 * cosSunZ));
      this.bMoonTerm1 = Math.pow(10, -0.4 * (this.magMoon + 54.32));
      if (cosMoonZ < 0) this.bMoonTerm1 *= 1 + cosMoonZ / 0.05;
      if (cosMoonZ < -0.05) this.bMoonTerm1 = 0;
      this.C3 = Math.pow(10, -0.4 * this.K * this.airMassMoon);
      this.bTwilightTerm = -6.724 + 22.918312 * (PI / 2 - Math.acos(cosSunZ));
      this.C4 = Math.pow(10, -0.4 * this.K * this.airMassSun);
    }
    getLuminance(cosDistMoon, cosDistSun, cosDistZenith) {
      const bKX = Math.pow(10, -0.4 * this.K * (1 / (cosDistZenith + 0.025 * Math.exp(-11 * cosDistZenith))));
      const distSun = Math.acos(Math.max(-1, Math.min(1, cosDistSun)));
      const FSv = 18886.28 / (distSun * distSun + 0.0007) + Math.pow(10, 6.15 - (distSun + 0.001) * 1.43239) + 229086.77 * (1.06 + cosDistSun * cosDistSun);
      const bDay = 9.289663e-12 * (1 - bKX) * (FSv * this.C4 + 440000 * (1 - this.C4));
      const bTw = Math.pow(10, this.bTwilightTerm + 0.063661977 * Math.acos(Math.max(-1, Math.min(1, cosDistZenith))) / (this.K > 0.05 ? this.K : 0.05)) * (1.7453293 / distSun) * (1 - bKX);
      let b = bTw < bDay ? bTw : bDay;
      if ((this.bNightTerm * bKX) / b > 0.01) b += (0.4 + 0.6 / Math.sqrt(0.04 + 0.96 * cosDistZenith * cosDistZenith)) * this.bNightTerm * bKX;
      return b < 0 ? 0 : b * (900900.9 * PI * 1e-4 * 3239389 * 2 * 1.5);
    }
  }

  // ---------- MilkyWay::draw brightness factor
  function milkyWayBrightness(drawer, atmosphereAverageLuminance, intensity = 1) {
    const nelm = luminanceToNELM(drawer.lp);
    const bortleIntensity = 1 + (15.5 - 2 * nelm);
    const lum = drawer.surfaceBrightnessToLuminance(12 + 0.15 * bortleIntensity);
    let aLum = drawer.eye.adaptLuminanceScaled(lum);
    aLum = Math.min(0.38, aLum * 2);
    let c = aLum * intensity;
    const atmFactor = Math.max(0.35, 50 * (0.02 - atmosphereAverageLuminance));
    c *= atmFactor * atmFactor;
    return { c: Math.max(0, c), bortleIntensity };
  }
  // fragment shader: extinctionFactor = pow(0.3, extinctionMag) * (1.1 - bortleIntensity*0.1)
  const milkyWayExtinction = (extMag, bortleIntensity) => Math.pow(0.3, extMag) * (1.1 - bortleIntensity * 0.1);

  return { mpsasToLuminance, luminanceToMPSAS, luminanceToNELM, nelmToBortle, Eye, SkyDrawer, Skybright, milkyWayBrightness, milkyWayExtinction };
})();
