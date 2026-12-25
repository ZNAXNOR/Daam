import {
	DeleteObjectCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";

let cachedClient: S3Client | null = null;

function getStorageConfig() {
	const endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
	const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
	const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();
	const region = process.env.AWS_REGION?.trim() || "us-east-2";
	const bucket = process.env.NEON_STORAGE_BUCKET?.trim() || "daam-public";

	return {
		endpoint,
		accessKeyId,
		secretAccessKey,
		region,
		bucket,
	};
}

export function isStorageConfigured(): boolean {
	const cfg = getStorageConfig();
	return Boolean(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket);
}

function getS3Client(): { client: S3Client; bucket: string; endpoint: string } {
	const cfg = getStorageConfig();
	if (!cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucket) {
		throw new Error(
			"Neon Object Storage environment variables are not configured.",
		);
	}

	if (!cachedClient) {
		cachedClient = new S3Client({
			region: cfg.region,
			endpoint: cfg.endpoint,
			forcePathStyle: true,
			requestChecksumCalculation: "WHEN_REQUIRED",
			credentials: {
				accessKeyId: cfg.accessKeyId,
				secretAccessKey: cfg.secretAccessKey,
			},
		});
	}

	return {
		client: cachedClient,
		bucket: cfg.bucket,
		endpoint: cfg.endpoint.replace(/\/$/, ""),
	};
}

export function buildPublicObjectUrl(key: string): string {
	const { endpoint, bucket } = getS3Client();
	const cleanKey = key.replace(/^\/+/, "");
	return `${endpoint}/${bucket}/${cleanKey}`;
}

export function extractOwnedObjectKey(
	url: string | null | undefined,
	requiredPrefix: string,
): string | null {
	if (!url || !isStorageConfigured()) return null;
	try {
		const { endpoint, bucket } = getS3Client();
		const parsedUrl = new URL(url);
		const parsedEndpoint = new URL(endpoint);
		if (parsedUrl.origin !== parsedEndpoint.origin) return null;

		const bucketPrefix = `/${bucket}/`;
		if (!parsedUrl.pathname.startsWith(bucketPrefix)) return null;

		const key = parsedUrl.pathname.slice(bucketPrefix.length);
		if (!key.startsWith(requiredPrefix)) return null;

		return key;
	} catch {
		return null;
	}
}

export async function uploadPublicObject(params: {
	key: string;
	body: Uint8Array;
	contentType: string;
	cacheControl?: string;
}): Promise<string> {
	const { client, bucket } = getS3Client();
	const cleanKey = params.key.replace(/^\/+/, "");

	await client.send(
		new PutObjectCommand({
			Bucket: bucket,
			Key: cleanKey,
			Body: params.body,
			ContentType: params.contentType,
			CacheControl: params.cacheControl ?? "public, max-age=31536000, immutable",
		}),
	);

	return buildPublicObjectUrl(cleanKey);
}

export async function deletePublicObject(key: string): Promise<void> {
	const { client, bucket } = getS3Client();
	const cleanKey = key.replace(/^\/+/, "");

	await client.send(
		new DeleteObjectCommand({
			Bucket: bucket,
			Key: cleanKey,
		}),
	);
}
