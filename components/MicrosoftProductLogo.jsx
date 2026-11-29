// Official Microsoft product artwork from the Microsoft Fabric brand CDN.
const products={onedrive:'onedrive',sharepoint:'sharepoint'};
export default function MicrosoftProductLogo({product}){
 return <div className="source-brand" aria-hidden="true"><img src={`https://static2.sharepointonline.com/files/fabric/assets/brand-icons/product/svg/${products[product]}_48x1.svg`} alt="" width="36" height="36"/></div>;
}
