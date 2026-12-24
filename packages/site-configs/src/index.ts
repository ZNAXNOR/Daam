import {
	SiteConfigSchema,
	SiteRegistrySchema,
	type SiteConfig,
	type SiteRegistry,
} from "@daam/contracts";
import rawRegistry from "../registry.json";
import amazonIn from "../sites/amazon_in.json";
import bigbasket from "../sites/bigbasket.json";
import blinkit from "../sites/blinkit.json";
import flipkart from "../sites/flipkart.json";
import instamart from "../sites/instamart.json";
import netmeds from "../sites/netmeds.json";
import orangeHealth from "../sites/orange_health.json";
import pharmeasy from "../sites/pharmeasy.json";
import tata1mg from "../sites/tata_1mg.json";
import truemeds from "../sites/truemeds.json";
import zepto from "../sites/zepto.json";

export const BUNDLED_SITE_REGISTRY: SiteRegistry = SiteRegistrySchema.parse(rawRegistry);

export const BUNDLED_SITE_CONFIGS: Record<string, SiteConfig> = {
	amazon_in: SiteConfigSchema.parse(amazonIn),
	bigbasket: SiteConfigSchema.parse(bigbasket),
	blinkit: SiteConfigSchema.parse(blinkit),
	flipkart: SiteConfigSchema.parse(flipkart),
	instamart: SiteConfigSchema.parse(instamart),
	netmeds: SiteConfigSchema.parse(netmeds),
	orange_health: SiteConfigSchema.parse(orangeHealth),
	pharmeasy: SiteConfigSchema.parse(pharmeasy),
	tata_1mg: SiteConfigSchema.parse(tata1mg),
	truemeds: SiteConfigSchema.parse(truemeds),
	zepto: SiteConfigSchema.parse(zepto),
};
