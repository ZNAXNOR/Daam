'use client';

import { DAAM_FEATURES } from '@/lib/features';
import { AddressModal } from './AddressModal';
import { AvatarModal } from './AvatarModal';
import { OnboardingOverlay } from './OnboardingOverlay';
import { ProductModal } from './ProductModal';
import { QrScanModal } from './QrScanModal';
import { Toast } from './Toast';

interface OverlayHostProps {
	standalone?: boolean;
}

export function OverlayHost({ standalone = false }: OverlayHostProps) {
	return (
		<>
			{!standalone && DAAM_FEATURES.onboardingGate && <OnboardingOverlay />}
			{!standalone && DAAM_FEATURES.addressModal && <AddressModal />}
			{!standalone && DAAM_FEATURES.avatarModal && <AvatarModal />}
			{!standalone && DAAM_FEATURES.productModal && <ProductModal />}
			{!standalone && DAAM_FEATURES.qrScanModal && <QrScanModal />}
			{DAAM_FEATURES.toastNotifications && <Toast />}
		</>
	);
}
