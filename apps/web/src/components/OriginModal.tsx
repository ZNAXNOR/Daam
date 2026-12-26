"use client";

import type React from "react";
import { useEffect, useState } from "react";

export interface OriginModalProps {
	id: string;
	isOpen: boolean;
	triggerEl: HTMLElement | null;
	onClose: () => void;
	zClass?: string;
	overlayClassName?: string;
	panelClassName: string;
	children: React.ReactNode;
}

/**
 * Origin-aware modal wrapper that zooms smoothly from the clicked card's screen center.
 * Locks body scroll and dismisses cleanly on backdrop click or Escape.
 */
export function OriginModal({
	id,
	isOpen,
	triggerEl,
	onClose,
	zClass = "z-[60]",
	overlayClassName = "p-4 sm:p-6",
	panelClassName,
	children,
}: OriginModalProps) {
	const [mounted, setMounted] = useState(false);
	const [animOpen, setAnimOpen] = useState(false);
	const [originStyle, setOriginStyle] = useState<React.CSSProperties>({});

	useEffect(() => {
		let raf1 = 0;
		let raf2 = 0;
		let timer: ReturnType<typeof setTimeout> | undefined;

		if (isOpen) {
			if (triggerEl && typeof triggerEl.getBoundingClientRect === "function") {
				const rect = triggerEl.getBoundingClientRect();
				const cx = window.innerWidth / 2;
				const cy = window.innerHeight / 2;
				const ox = rect.left + rect.width / 2;
				const oy = rect.top + rect.height / 2;
				setOriginStyle({
					["--origin-dx" as string]: `${Math.round(ox - cx)}px`,
					["--origin-dy" as string]: `${Math.round(oy - cy)}px`,
					["--origin-scale" as string]: "0.78",
				});
			} else {
				setOriginStyle({
					["--origin-dx" as string]: "0px",
					["--origin-dy" as string]: "18px",
					["--origin-scale" as string]: "0.94",
				});
			}
			setMounted(true);
			raf1 = requestAnimationFrame(() => {
				raf2 = requestAnimationFrame(() => {
					setAnimOpen(true);
				});
			});
		} else if (mounted) {
			if (triggerEl && document.body.contains(triggerEl)) {
				const rect = triggerEl.getBoundingClientRect();
				const cx = window.innerWidth / 2;
				const cy = window.innerHeight / 2;
				const ox = rect.left + rect.width / 2;
				const oy = rect.top + rect.height / 2;
				setOriginStyle({
					["--origin-dx" as string]: `${Math.round(ox - cx)}px`,
					["--origin-dy" as string]: `${Math.round(oy - cy)}px`,
					["--origin-scale" as string]: "0.78",
				});
			}
			setAnimOpen(false);
			timer = setTimeout(() => {
				setMounted(false);
			}, 280);
		}

		return () => {
			cancelAnimationFrame(raf1);
			cancelAnimationFrame(raf2);
			if (timer) clearTimeout(timer);
		};
	}, [isOpen, mounted, triggerEl]);

	// Dismiss on Escape and prevent background scrolling while open.
	useEffect(() => {
		if (!isOpen) return;
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => {
			document.body.style.overflow = prevOverflow;
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [isOpen, onClose]);

	if (!mounted) return null;

	return (
		<div
			id={id}
			role="dialog"
			aria-modal="true"
			onClick={(e) => {
				if (e.target === e.currentTarget) onClose();
			}}
			className={`fixed inset-0 ${zClass} flex items-center justify-center ${overlayClassName} modal-backdrop ${animOpen ? "is-open" : ""}`}
		>
			<div className={panelClassName} style={originStyle}>
				{children}
			</div>
		</div>
	);
}
