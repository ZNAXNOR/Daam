function isTransientWakeupError(error: unknown): boolean {
	const message = error instanceof Error ? error.message : String(error);
	if (/extension context invalidated/i.test(message)) {
		return false;
	}
	return /receiving end does not exist|message port closed|could not establish connection|could not connect to the receiver/i.test(
		message,
	);
}

function delay(milliseconds: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function sendRuntimeMessage<T>(message: unknown, retries = 1): Promise<T> {
	try {
		const response: unknown = await browser.runtime.sendMessage(message);
		return response as T;
	} catch (error) {
		if (retries <= 0 || !isTransientWakeupError(error)) {
			throw error;
		}
		await delay(300);
		return sendRuntimeMessage<T>(message, retries - 1);
	}
}
