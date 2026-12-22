<?php
// Loaded by MediaWiki 1.39 only. No database writes, email or passwords.
defined( 'MEDIAWIKI' ) || exit;

final class SpecialOverforKonto extends SpecialPage {
    public function __construct() {
        parent::__construct( 'OverforKonto', '', false );
    }

    public function execute( $subPage ) {
        $out = $this->getOutput();
        $out->disableClientCache();
        $out->setCdnMaxage( 0 );
        $out->setRobotPolicy( 'noindex,nofollow' );
        $this->requireLogin();
        $user = $this->getUser();
        $out->setPageTitle( 'Overfør brukernavnet ditt' );
        if ( $this->getRequest()->getProtocol() !== 'https'
            || $user->isBlocked() || !$user->getEmail() ) {
            $out->addWikiTextAsInterface( 'Du kan ikke hente en kode her. Be om hjelp på den nye kontosiden.' );
            return;
        }
        $payload = 'dk1.' . $user->getId() . '.' . time() . '.' . bin2hex( random_bytes( 12 ) );
        $signature = sodium_crypto_sign_detached( $payload, file_get_contents( __DIR__ . '/signing.key' ) );
        $code = $payload . '.' . sodium_bin2base64( $signature, SODIUM_BASE64_VARIANT_URLSAFE_NO_PADDING );
        $out->addHTML( '<p>Lim inn koden på kontosiden på dykkepedia.com innen 15 minutter. Ikke del den med andre.</p>' .
            Html::element( 'textarea', [ 'readonly' => 'readonly', 'rows' => '5', 'aria-label' => 'Overføringskode' ], $code ) .
            '<p>Du må også bekrefte e-postadressen fra forrige versjon av Dykkepedia og opprette en passnøkkel.</p>' );
    }
}
