<?php
defined( 'MEDIAWIKI' ) || exit;

// The archive and live site must never share a session or redirect a login to HTTP.
if ( ( $_SERVER['HTTP_HOST'] ?? '' ) === 'arkiv.dykkepedia.no' ) {
    $wgServer = 'https://arkiv.dykkepedia.no';
    $wgCanonicalServer = $wgServer;
    $wgCookieSecure = true;
    $wgCookieDomain = '';
}
$wgAutoloadClasses['SpecialOverforKonto'] = __DIR__ . '/OverforKonto.php';
$wgSpecialPages['OverforKonto'] = 'SpecialOverforKonto';
