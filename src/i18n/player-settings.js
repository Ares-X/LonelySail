import { byId } from '../ui/dom.js';
import { applyFleetShortcutLanguage, applySailclothLanguage, boatyardText } from './boatyard-card.js';
import {localizeSceneCourses} from './world-places.js';
import {applyPageText,localizeWeatherPresets} from './page.js';
import { CompassTape } from '../ui/compass-tape.js';
import { localizeHelmReadout } from '../ui/helm-readout.js';
import { localizeMasthead } from '../ui/masthead.js';
import { passageRateText } from '../navigation/text.js';
import { readLocal, readSession, writeLocal } from '../storage/keys.js';
import { languageName, nativeLanguageName, preferredLanguage, setLanguage, t } from './language.js';
import { graphicsRecoveryKey } from '../startup/cover-state.js';

const key = 'lone-sail.language';

export function automaticQualityReadout() {
  return t('settings','qualityAutomaticValue');
}

export function applyFleetCardLanguage(list) {
  const tag = document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
  for (const label of list.querySelectorAll('[data-fleet-stat]')) {
    const {fleetStat,value} = label.dataset;
    label.lang=tag;
    label.textContent=fleetStat==='draft' || fleetStat==='rating' ?
      t('fleet',fleetStat,{[fleetStat]:value}) : boatyardText(fleetStat,value===undefined ? undefined : {value});
  }
}

export function applyTrialSceneLanguage(link) {
  localizeSceneCourses(byId('scene-course'));
  link.lang = document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
  link.textContent = t('settings',link.target==='_self' ? 'trialSceneSwitch' : 'trialSceneOpen');
}

export function applyTrialSurgeLanguage(button) {
  button.lang = document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
  button.textContent = t('settings',button.disabled ? 'trialSurgePassing' : 'trialSurgePractice');
}

export function helmAxisValueText(percent) {
  if (percent===0) return t('settings','touchHelmCentered');
  return t('settings',percent<0 ? 'touchHelmLeft' : 'touchHelmRight',{percent:Math.abs(percent)});
}

export function initializeLanguageSettings() {
  const selector = byId('game-language'), swap = byId('departure-language');
  // The URL can request low-memory mode without an interrupted renderer.
  byId('graphics-recovery-note').dataset.pageCopy=readSession(graphicsRecoveryKey)==='1' ? 'graphicsRecovery' : 'lowMemoryGraphics';
  const apply = language => {
    setLanguage(language);
    for (const option of selector.options) option.textContent=languageName(option.value);
    selector.value = language;
    swap.value = language==='zh' ? 'en' : 'zh';
    swap.lang = swap.value==='zh' ? 'zh-Hans' : 'en';
    swap.textContent = nativeLanguageName(swap.value);
    window.LoneSailCover.applyStartupLanguage(language);
    CompassTape.localize();
    localizeHelmReadout();
    localizeMasthead();
    const tag = language==='zh' ? 'zh-Hans' : 'en';
    applyPageText(document,tag);
    for (const [id,word,attr] of [
      ['deck-tools-toggle','deckToolsTitle','title'], ['deck-tools-label','deckTools'],
      ['cabin-controls','deckToolsRest','aria-label'],
      ['cabin-leave','deckRestStop'], ['cabin-lamp','deckRestCandle'],
      ['cabin-seat','deckRestTea'], ['cabin-steady','deckRestSteady'],
      ['helm','touchHelmGroup','aria-label'], ['helm-axis','touchHelmAxis','aria-label'],
      ['manual-pace','manualPaceHint','title'],
      ['free-open-label','freeToolbar'], ['free-weather-label','freeWeather'], ['free-sail-close','freeClose','aria-label'],
      ['free-hour-label','freeClockTime'], ['free-pause-label','freeClockPause'],
      ['free-fleet-label','freeFleetLabel'], ['free-fleet-note','freeFleetNote'],
      ['free-chart-label','freeTeleport'], ['free-chart-note','freeTeleportNote'], ['chart-teleport','freeTeleport'],
      ['fleet-title','boatyardTitle'],
      ['help-open','manualTitle','title'], ['help-open-label','manual'],
      ['help-title','manual'], ['help-close','manualClose','aria-label'],
      ['help-tabs','manualSections','aria-label'],
      ['manual-trial-label','manualTrial'], ['manual-helm-label','manualHelm'], ['manual-living-label','manualLiving'],
      ['settings-tab-label','tab'], ['game-language-label','language'],
      ['assist-heading-label','assistHeading'], ['assist-preset-label','assistPreset'], ['assist-preset-note','assistPresetNote'],
      ['assist-trim-label','assistTrim'], ['assist-trim-note','assistTrimNote'],
      ['assist-reef-label','assistReef'], ['assist-reef-note','assistReefNote'],
      ['assist-hold-label','assistHold'], ['assist-hold-note','assistHoldNote'],
      ['assist-crew-label','assistCrew'], ['assist-crew-note','assistCrewNote'],
      ['sound-graphics-title','soundGraphicsTitle'], ['music-volume-label','musicVolume'],
      ['environment-effects-label','environmentEffects'], ['music-toggle','playMusic'],
      ['camp-audio-title','campAudioTitle'], ['camp-fire-sound-label','campFireSound'], ['camp-roof-sound-label','campRoofSound'],
      ['auto-quality-label','autoQuality'], ['manual-quality-label','manualQuality'],
      ['calm-interface-label','reduceInterfaceMotion'], ['calm-interface-note','reduceInterfaceMotionNote'],
      ['eco-quality-label','ecoQuality'], ['eco-quality-note','ecoQualityNote'],
      ['telemetry-toggle-label','telemetryLabel'], ['telemetry-toggle-note','telemetryNote'],
      ['drift-lantern-label','lanternMode'],
      ['helm-intro-heading','helmIntroHeading'], ['helm-manual-pace','helmManualPace'],
      ['helm-steer-hold','helmSteerHold'], ['helm-steer-first-haul','helmSteerFirstHaul'],
      ['helm-steer-port','helmSteerPort'], ['helm-steer-starboard','helmSteerStarboard'],
      ['helm-steer-same-time','helmSteerSameTime'], ['helm-steer-lower','helmSteerLower'],
      ['helm-trim-tap','helmTrimTap'], ['helm-trim-alternate','helmTrimAlternate'],
      ['helm-trim-hold','helmTrimHold'], ['helm-trim-trim','helmTrimTrim'],
      ['helm-trim-ease','helmTrimEase'], ['helm-trim-assist','helmTrimAssist'],
      ['helm-look-camera','helmLookCamera'], ['helm-look-boatyard','helmLookBoatyard'],
      ['helm-look-dive','helmLookDive'], ['helm-rest-aboard','helmRestAboard'],
      ['helm-rest-exit','helmRestExit'], ['helm-wave-rescue','helmWaveRescue'],
      ['helm-storm-canvas','helmStormCanvas'], ['helm-storm-cargo','helmStormCargo'], ['helm-ship-history','helmShipHistory'],
      ['helm-chart-heading','helmChartHeading'], ['helm-chart-open','helmChartOpen'],
      ['helm-chart-route','helmChartRoute'], ['helm-chart-or','helmChartOr'],
      ['helm-chart-takeover','helmChartTakeover'], ['helm-trial-heading','helmTrialHeading'],
      ['helm-trial-practice','helmTrialPractice'],
      ['helm-gust-patches','helmGustPatches'], ['helm-gust-spill','helmGustSpill'],
      ['living-harbor-approach','livingHarborApproach'], ['living-anchor-and-rest','livingAnchorAndRest'],
      ['living-fish-boat-heading','livingFishBoatHeading'], ['living-fish-ready-key','livingFishReadyKey'],
      ['living-fish-ready-aim','livingFishReadyAim'], ['living-fish-aim-distance','livingFishAimDistance'],
      ['living-fish-cast','livingFishCast'], ['living-fish-float-heading','livingFishFloatHeading'],
      ['living-fish-float-sign','livingFishFloatSign'],
      ['fish-kit-label','tackleOpen'], ['fish-range-label','tackleCastDistance'],
      ['fish-range','tackleCastDistanceMetres','aria-label'],
      ['fish-sound','tackleSoundDepth'], ['fish-sound','tackleSoundDepthTitle','title'],
      ['fish-float-depth-label','tackleFloatDepth'], ['fish-float-note','tackleFloatDepthNote'],
      ['fish-float-weight-label','tackleFloatWeight'], ['fish-float-weight-note','tackleFloatWeightNote'],
      ['living-fish-troll-title','livingFishTrollTitle'], ['living-fish-troll-start','livingFishTrollStart'],
      ['living-fish-troll-steer','livingFishTrollSteer'], ['living-fish-troll-strike','livingFishTrollStrike'],
      ['living-fish-lure-title','livingFishLureTitle'], ['living-fish-lure-reel','livingFishLureReel'],
      ['living-fish-lure-flick','livingFishLureFlick'], ['living-fish-lure-strike','livingFishLureStrike'],
      ['living-fish-bottom-title','livingFishBottomTitle'], ['living-fish-bottom-sound','livingFishBottomSound'],
      ['living-fish-bottom-strike','livingFishBottomStrike'],
      ['living-fish-landing-title','livingFishLandingTitle'], ['living-fish-landing-run','livingFishLandingRun'],
      ['living-fish-landing-drag','livingFishLandingDrag'], ['living-fish-landing-drop','livingFishLandingDrop'],
      ['living-fish-landing-reel','livingFishLandingReel'], ['living-fish-landing-approach','livingFishLandingApproach'],
      ['living-fish-landing-attempt','livingFishLandingAttempt'],
      ['living-ashore-heading','livingAshoreHeading'], ['living-ashore-hands','livingAshoreHands'], ['living-tower-stores','livingTowerStores'],
      ['living-ashore-pitch','livingAshorePitch'],
      ['living-ashore-fire','livingAshoreFire'], ['living-ashore-fish','livingAshoreFish'],
      ['living-ashore-morning','livingAshoreMorning'],
      ['living-mail-heading','livingMailHeading'], ['living-mail-approach','livingMailApproach'],
      ['trial-sailing-view-label','trialSailingView'], ['trial-view-chase','trialViewChase'],
      ['trial-view-distant','trialViewDistant'], ['trial-view-deck','trialViewDeck'],
      ['trial-deck-walk-start','trialDeckWalkStart'], ['trial-deck-walk-actions','trialDeckWalkActions'],
      ['trial-clock-title','trialClockTitle'], ['trial-clock-start','trialClockStart'],
      ['trial-clock-pause','trialClockPause'], ['trial-clock-slower','trialClockSlower'],
      ['trial-clock-faster','trialClockFaster'], ['trial-clock-music','trialClockMusic'],
      ['trial-clock-interface','trialClockInterface'], ['trial-shortcuts-title','trialShortcutsTitle'],
      ['trial-shortcuts-enable','trialShortcutsEnable'], ['trial-shortcuts-weather','trialShortcutsWeather'],
      ['trial-shortcuts-time','trialShortcutsTime'],
      ['trial-scene-label','trialSceneLabel'], ['rain-lighthouse-start','trialLighthousePractice'],
      ['trial-lighthouse-note','trialLighthouseNote'],
      ['trial-preview-weather-label','trialPreviewLabel'], ['trial-preview-natural-weather','trialPreviewNatural'],
      ['living-work-heading','livingWorkHeading'], ['living-work-key','livingWorkKey'],
      ['living-work-office','livingWorkOffice'], ['living-work-sightings','livingWorkSightings']
    ]) {
      const node=byId(id), value=t('settings',word);
      node.lang=tag;
      if (attr) node.setAttribute(attr,value);
      else node.textContent=value;
    }
    for (const [id,word,selector='.tool-label'] of [
      ['anchor-drop','deckToolsAnchor','span'], ['deck-camera','deckToolsSpyglass'],
      ['cabin-open','deckToolsRest'], ['trial-start','deckToolsThreeGateTrial']
    ]) {
      const button=byId(id);
      button.lang=tag;
      button.querySelector(selector).textContent=t('settings',word);
    }
    const helm=byId('helm'), axis=byId('helm-axis');
    for (const [code,word] of [['KeyA','touchHelmSteerLeft'], ['KeyD','touchHelmSteerRight']]) {
      helm.querySelector('[data-steer="'+code+'"]').setAttribute('aria-label',t('settings',word));
    }
    axis.setAttribute('aria-valuetext',helmAxisValueText(Number(axis.getAttribute('aria-valuenow'))));
    const trialPanel=byId('trial-panel'), stopTrial=byId('trial-stop'), endTrial=t('navigation','trialEnd');
    trialPanel.lang=tag;
    trialPanel.setAttribute('aria-label',t('navigation','trialPanel'));
    stopTrial.title=endTrial;
    stopTrial.setAttribute('aria-label',endTrial);
    byId('trial-plot').setAttribute('aria-label',t('navigation','trialPlotLabel'));
    byId('trial-again').textContent=t('navigation','trialRetry');
    byId('trial-scene-station').setAttribute('aria-label',t('settings','trialSceneGroup'));
    applyTrialSceneLanguage(byId('scene-sail'));
    byId('weather-mode').title=t('settings','trialPreviewHint');
    applyTrialSurgeLanguage(byId('sea-surge'));
    const quality=byId('qual'), qualityOutput=quality.labels[0].querySelector('output');
    qualityOutput.lang=tag;
    if (quality.disabled) qualityOutput.value=automaticQualityReadout();
    for (const option of byId('drift-lantern-mode').options) {
      option.lang=tag;
      option.textContent=t('settings','lanternMode-'+option.value);
    }
    const portOpen=byId('port-open');
    portOpen.lang=tag;
    portOpen.title=t('port-office','toolbarTitle');
    byId('port-open-label').textContent=t('port-office','toolbarLabel');
    for (const id of ['weather-mode','free-weather'])
      localizeWeatherPresets(byId(id),tag);
    const floatDepth=byId('fish-float-depth'), floatWeight=byId('fish-float-weight');
    floatDepth.lang=floatWeight.lang=tag;
    for (const option of floatDepth.options)
      option.textContent=t('navigation','meters',{value:option.value});
    for (const option of floatWeight.options)
      option.textContent=t('settings','tackleFloatWeight-'+option.value);
    const positions=byId('deck-positions');
    positions.lang=tag;
    for (const button of positions.querySelectorAll('[data-deck-station]'))
      button.textContent=t('deck-stations',button.dataset.deckStation);
    for (const [id,word] of [['deck-controls','title'], ['deck-positions','positions'], ['deck-gear','gear']])
      byId(id).setAttribute('aria-label',t('deck-stations',word));
    const viewToggle=byId('view-toggle'), viewLabel=t('deck-stations','viewMode');
    viewToggle.lang=tag;
    viewToggle.querySelector('.tool-label').textContent=viewLabel;
    byId('sail-trim').dataset.hudShortcut='U '+viewLabel;
    for (const [id,word] of [['deck-walk-label','open'], ['deck-leave','leave'],
      ['deck-hide-hud','hideInterface'], ['deck-show-hud','showInterface']]) {
      const node=byId(id);
      node.lang=tag;
      node.textContent=t('deck-stations',word);
    }
    for (const id of ['deck-seat','deck-glass','deck-light']) byId(id).lang=tag;
    byId('voyage-swim').lang=tag;
    byId('swim-title').textContent=t('swim-rescue','title');
    byId('voyage-climb').textContent=t('swim-rescue','climb');
    const directions=byId('swim-controls');
    directions.setAttribute('aria-label',t('swim-rescue','directions'));
    for (const button of directions.querySelectorAll('[data-swim]'))
      button.setAttribute('aria-label',t('swim-rescue',button.dataset.swim));
    for (const option of byId('assist-preset').options) {
      option.lang=tag;
      option.textContent=t('settings','assistPreset-'+option.value);
    }
    for (const [id,word] of [
      ['save-tab-label','saveTab'], ['save-backup-title','backupTitle'], ['campaign-save-help','backupHelp'],
      ['save-export','exportButton'], ['save-import','importTitle'], ['save-previous','restorePreviousButton'],
      ['preview-save-prefix','previewSavePrefix'], ['campaign-sail','switchToStoryVoyage'], ['preview-save-suffix','previewSaveSuffix']
    ]) {
      const node=byId(id);
      node.lang=tag;
      node.textContent=t('storage',word);
    }
    for (const [id,word,attribute] of [
      ['sail-trim','rigInstrument','aria-label'], ['gauge','rigGauge','aria-label'],
      ['rig-controls','rigControls','aria-label'], ['sheet-controls','rigSheetControls','aria-label'],
      ['trim-mode','rigModeHint','title'], ['spill-wind','rigSpillTip','title']
    ]) {
      const node=byId(id);
      node.lang=tag;
      node.setAttribute(attribute,t('navigation',word));
    }
    for (const [id,word] of [['rig-toggle','rigOpen'],['spill-wind','rigSpill']])
      byId(id).firstChild.textContent=t('navigation',word)+' ';
    for (const [code,label,hint] of [
      ['KeyQ','rigSheetIn','rigSheetInHint'],['KeyE','rigEaseSheet','rigEaseSheetHint'],
      ['KeyW','rigRaiseSail','rigRaiseSailHint'],['KeyS','rigLowerSail','rigLowerSailHint']
    ]) {
      const button=byId('sheet-controls').querySelector('[data-steer="'+code+'"]');
      button.textContent=t('navigation',label);
      button.setAttribute('aria-label',t('navigation',hint));
    }
    for (const [id,word,attribute] of [
      ['instruments','hudSpeedAndSea','aria-label'], ['speed-astern','hudSpeedAstern'], ['speed-unit','hudSpeedUnit'],
      ['chart-open-label','chartOpen'], ['chart-open','chartOpenTitle','title'], ['chart-open','chartOpenTitle','aria-label'],
      ['sea-depart','chartCastOff'], ['sea-depart','chartCastOffTitle','title'],
      ['rlyeh-depart','chartCastOffFromFog'], ['rlyeh-depart','chartCastOffTitle','title'],
      ['chart-world','worldChartView'], ['chart-local','coastalChartView'],
      ['chart-scale-group','chartViewGroup','aria-label'],
      ['chart-plot','chartPlotLabel','aria-label'],
      ['chart-directory-title','chartDirectoryTitle'], ['chart-directory-group','chartDirectoryGroup','aria-label'],
      ['chart-waters','chartDirectoryWaters'], ['chart-coasts','chartDirectoryLandmarks'],
      ['chart-survey-mode','chartSurveyMode'], ['chart-survey-empty','chartSurveyHint'],
      ['chart-survey-alias-label','chartSurveyAlias'], ['chart-survey-alias','chartSurveyAliasPlaceholder','placeholder'],
      ['chart-survey-alias-save','chartSurveyAliasSave'], ['chart-survey-coordinate-label','chartSurveyCoordinates'],
      ['chart-survey-card','chartSurveyDownload'],
      ['chart-key-boat','chartKeyBoat'], ['chart-key-wind','chartKeyWind'], ['chart-key-storm','chartKeyStorm'], ['chart-key-current','chartKeyCurrent'],
      ['chart-key-own-track','chartKeyOwnTrack'], ['chart-key-escort','chartKeyEscort'], ['chart-key-pilot','chartKeyPilot'],
      ['chart-out','chartZoomOut','aria-label'], ['chart-in','chartZoomIn','aria-label'],
      ['chart-center','chartCenterBoat','aria-label'],
      ['chart-steer','chartTakeHelm'], ['clear-target','chartClearTarget'], ['chart-sea-notes','chartMarginalia'],
      ['tack-options','chartTackGroup','aria-label'], ['chart-wind-label','chartTrueWindFrom'], ['chart-heading-label','chartHeading'], ['chart-current-label','chartCurrentToward'],
      ['chart-tides-title','chartTideTitle'], ['chart-tides-table','chartTideTable','aria-label'], ['chart-tides-note','chartTideNote'],
      ['chart-weather-title','chartForecastTitle'], ['chart-weather-table','chartForecastTable','aria-label'],
      ['chart-weather-time','chartForecastShipTime'], ['chart-weather-here','chartForecastHere'], ['chart-weather-route','chartForecastAlongRoute']
    ]) {
      const node=byId(id), label=t('navigation',word);
      node.lang=tag;
      if (attribute) node.setAttribute(attribute,label);
      else node.textContent=label;
      if (id==='chart-center') node.title=label;
    }
    for (const id of ['chart-destination','chart-nearest','southern-approach','chart-readings','chart-risk','chart-weather','chart-tides','chart-drag-hint','chart-survey-status']) byId(id).lang=tag;
    for (const hours of [1,3]) byId('chart-weather-hour-'+hours).textContent=t('navigation','chartForecastHour',{hours});
    byId('chart-detail').setAttribute('aria-label',t('navigation','chartPilotNotes'));
    const bottles=byId('sea-bottles-open');
    bottles.lang=tag;
    bottles.textContent=t('community','bottleTitle');
    const passageStart=byId('passage-start'), passageRate=byId('passage-rate');
    passageStart.lang=passageRate.lang=tag;
    passageStart.textContent=t('navigation',passageStart.dataset.navigationText ?? 'pilotFollow');
    passageRate.setAttribute('aria-label',t('navigation','pilotRateLabel'));
    for (const option of passageRate.options) option.textContent=passageRateText(Number(option.value));
    const chartTitle=byId('chart-title'), titleWord=chartTitle.dataset.chartTitle;
    if (titleWord) {
      chartTitle.lang=tag;
      chartTitle.textContent=t('navigation',titleWord);
    }
    for (const [id,word] of [['chart-share-position','copyPositionLabel'], ['chart-share','copyMarkLabel']]) {
      const button=byId(id);
      button.lang=tag;
      button.textContent=t('navigation',word);
    }
    const shareLink=byId('chart-share-link'), shareStatus=byId('chart-share-status');
    shareLink.lang=shareStatus.lang=tag;
    shareLink.setAttribute('aria-label',t('navigation','shareLinkLabel'));
    if (!shareStatus.hidden && shareStatus.dataset.navigationText)
      shareStatus.textContent=t('navigation',shareStatus.dataset.navigationText);
    applyFleetCardLanguage(byId('fleet-list'));
    applyFleetCardLanguage(byId('office-content'));
    applyFleetShortcutLanguage(byId('fleet-open'),language);
    const closeFleet=byId('fleet-close');
    closeFleet.lang=tag;
    closeFleet.setAttribute('aria-label',boatyardText('close'));
    const seamanship=byId('fleet-seamanship');
    seamanship.lang=tag;
    seamanship.setAttribute('aria-label',boatyardText('seamanshipLabel'));
    for (const [id,key] of [['fleet-name-label','identityName'], ['fleet-dye-label','identityCloth'],
      ['fleet-identity-save','identitySave'], ['fleet-name-hint','identityHint']]) {
      const field=byId(id);
      field.textContent=boatyardText(key);
      field.lang=tag;
    }
    byId('fleet-identity-status').lang=tag;
    applySailclothLanguage(byId('fleet-dye'),language);
  };
  apply(preferredLanguage(readLocal(key),navigator.language));
  selector.onchange=() => {
    const language=preferredLanguage(selector.value,navigator.language);
    writeLocal(key,language);
    apply(language);
  };
  // The start page has no toolbar, so it offers the other language by name.
  swap.onclick=() => {
    selector.value=swap.value;
    selector.dispatchEvent(new Event('change'));
  };
}
