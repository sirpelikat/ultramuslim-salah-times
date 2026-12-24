export const els = {};

export function cacheElements() {
  const ids = [
    'headerLocationName', 'openLocationBtn', 'closeLocationBtn', 'locationModal',
    'locationSheet', 'locationBackdrop', 'sheetDragHandle',
    'autoDetectBtn', 'citySearchForm', 'citySearchInput', 'searchStatusMsg', 'cityPresetsGrid',
    'muteToggleBtn', 'muteStateLabel', 'soundOnIcon', 'soundOffIcon', 'themeToggleBtn', 'themeModeLabel',
    'dataSourceBadge', 'methodBadge', 'liveClock', 'gregorianDate', 'hijriDate',
    'nextPrayerName', 'nextPrayerTimeLabel', 'countdownTimer', 'countdownProgress',
    'prevPrayerLabel', 'progressPercentLabel',
    'trackerSummary', 'trackerProgressBar', 'prayerListContainer',
    'qiblaDegrees', 'qiblaCardinal', 'qiblaDistance', 'qiblaGpsBadge', 'qiblaAlignedBadge',
    'qiblaOuterRing', 'qiblaDialGroup', 'qiblaNeedleGroup',
    'enableCompassBtn', 'refreshCompassBtn', 'refreshCompassIcon',
    'compassBtnLabel', 'compassStatusText',
    'notifStatusBadge', 'alertBeforeSelect', 'customBeforeContainer', 'alertBeforeCustomInput',
    'alertDuringCheckbox', 'uncompletedReminderCheckbox', 'dailyHadithNotifCheckbox',
    'dailyHadithTimeRow', 'dailyHadithTimeInput', 'reminderSummaryText', 'alertSoundSelect',
    'enableNotifBtn', 'testReminderBtn', 'testSubuhBtn',
    'androidReliabilityCard', 'relExactAlarmBtn', 'relExactAlarmBadge',
    'relFullScreenBtn', 'relFullScreenBadge', 'relBatteryBtn', 'relBatteryBadge',
    'relAutoStartBtn', 'relOemLabel', 'resetAlarmsBtn',
    'reflectionHeading', 'reflectionSourceBadge', 'langToggleBtn',
    'savedReflectionsBtn', 'savedReflectionsCount', 'togglePersonaliseBtn',
    'reflectionPersonalisePanel', 'hadisSearchForm', 'hadisSearchInput',
    'clearHadisSearchBtn', 'hadisSearchStatus', 'hadisCollectionSelect',
    'reflectionTopicsGrid', 'showArabicCheckbox', 'reflectionBody',
    'nextReflectionBtn', 'bookmarkReflectionBtn', 'shareReflectionBtn',
    'calcMethodSelect', 'asrSchoolSelect', 'saveSettingsBtn',
    'installAppCard', 'installAppHint', 'installAppBtn',
    'prayerAlertToast', 'toastCard', 'toastTitle', 'toastMessage', 'dismissToastBtn',
    'mobileNavIndicator',
    'page-dashboard', 'tab-today', 'section-prayers', 'tab-hadith', 'tab-qibla', 'tab-settings',
  ];
  ids.forEach(id => { els[id] = document.getElementById(id); });
  els.themeMeta = document.querySelector('meta[name="theme-color"]');
  els.mobileNavBtns = document.querySelectorAll('.mobile-nav-btn');
  els.desktopPageBtns = document.querySelectorAll('.desktop-page-btn');
}
