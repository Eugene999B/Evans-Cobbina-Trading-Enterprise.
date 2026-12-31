"use strict";
const sharp = require("sharp");
const BRANCHES = ["TAKYIKROM", "BESEASE"];
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const schema = [
  `CREATE TABLE IF NOT EXISTS evans_catalogue_settings (
    branch_id INT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT TRUE,
    show_prices BOOLEAN NOT NULL DEFAULT FALSE, updated_by INT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`,
  `CREATE TABLE IF NOT EXISTS evans_catalogue_products (
    product_id INT PRIMARY KEY, branch_id INT NOT NULL, published BOOLEAN NOT NULL DEFAULT FALSE,
    description VARCHAR(500) NOT NULL DEFAULT '', photo MEDIUMBLOB NULL,
    updated_by INT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_evans_catalogue_branch (branch_id,published,product_id),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`
];
async function ensureCatalogueSchema(connection) { for(const sql of schema) await connection.query(sql); }
function problem(message,statusCode=400){return Object.assign(new Error(message),{statusCode});}
function canPublish(user){return ["admin","manager"].includes(String(user?.role||"").toLowerCase());}
async function prepareCatalogue(input,user){
  if(input===undefined)return null;
  if(!canPublish(user))throw problem("Only branch administrators and managers can manage public product listings.",403);
  if(!input||typeof input!=="object"||typeof input.published!=="boolean"||typeof input.description!=="string"||input.description.length>500)throw problem("Invalid catalogue details.");
  let photo;
  if(input.photo===null)photo=null;
  else if(input.photo!==undefined){
    if(typeof input.photo!=="string"||input.photo.length>MAX_IMAGE_BYTES*4/3+50||!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(input.photo))throw problem("Choose a JPG, PNG or WebP photo no larger than 3 MB.");
    const bytes=Buffer.from(input.photo.split(",")[1],"base64");
    if(bytes.length>MAX_IMAGE_BYTES)throw problem("Photo exceeds 3 MB.");
    try{
      const image=sharp(bytes,{limitInputPixels:20_000_000,failOn:"error"});
      const metadata=await image.metadata();
      if(!["jpeg","png","webp"].includes(metadata.format)||metadata.pages>1)throw Error("Invalid image");
      photo=await image.rotate().resize(1000,1000,{fit:"inside",withoutEnlargement:true}).webp({quality:78}).toBuffer();
      if(photo.length>700000)photo=await sharp(photo).resize(750,750,{fit:"inside"}).webp({quality:68}).toBuffer();
      if(photo.length>700000)throw Error("Image too large");
    }catch{throw problem("This image could not be processed. Choose a valid JPG, PNG or WebP photo.");}
  }
  return {published:input.published,description:input.description.trim(),photo};
}
async function saveCatalogue(connection,{productId,branchId,userId,catalogue}){
  if(!catalogue)return;
  const [[existing]]=await connection.query("SELECT branch_id,photo IS NOT NULL AS has_photo FROM evans_catalogue_products WHERE product_id=? FOR UPDATE",[productId]);
  if(existing&&Number(existing.branch_id)!==Number(branchId))throw problem("Catalogue record belongs to another branch.",403);
  const hasPhoto=catalogue.photo===undefined?Boolean(existing?.has_photo):Boolean(catalogue.photo);
  if(catalogue.published&&!hasPhoto)throw problem("Upload a product photo before publishing it.");
  await connection.query(`INSERT INTO evans_catalogue_products
    (product_id,branch_id,published,description,photo,updated_by) VALUES (?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE published=VALUES(published),description=VALUES(description),
      photo=IF(?,VALUES(photo),photo),updated_by=VALUES(updated_by)`,
    [productId,branchId,catalogue.published,catalogue.description,catalogue.photo??null,userId,catalogue.photo!==undefined]);
}
function publicProduct(row){
  const data={id:Number(row.id),name:row.name,category:row.category||"Other supplies",size:row.size||"",description:row.description||"",branch:row.branch_name,branch_code:row.branch_code,unit:row.stock_unit||"piece",available:Boolean(row.available),image:"/api/catalogue/photo/"+Number(row.id)};
  if(Number(row.show_prices)===1&&row.selling_price!=null)data.price=Number(row.selling_price);
  return data;
}
const publicJoin=`FROM evans_catalogue_products c JOIN products p ON p.id=c.product_id AND p.branch_id=c.branch_id
  JOIN branches b ON b.id=p.branch_id LEFT JOIN evans_catalogue_settings s ON s.branch_id=b.id
  WHERE p.is_active=1 AND b.is_active=1 AND b.code IN ('TAKYIKROM','BESEASE')
    AND c.published=1 AND c.photo IS NOT NULL AND COALESCE(s.enabled,1)=1`;
module.exports={BRANCHES,ensureCatalogueSchema,prepareCatalogue,saveCatalogue,canPublish,publicProduct,publicJoin,problem};
