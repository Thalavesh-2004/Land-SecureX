const nodemailer=require("nodemailer")
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const { Pool } = require("pg");

const transporter=nodemailer.createTransport(
  {
    service:"gmail",
    auth:{
      user:"your email",
      pass:"your pswd"
    }

  }
)

const app = express();
app.use(cors());
app.use(bodyParser.json());

const pool = new Pool({
  user: "postgres",
  host: "localhost",
  database: "db",
  password: "dbpswd",
  port: 5432
});

// Save Government Land
app.post("/govland", async (req, res) => {

 const {coords, owner, phone, email} = req.body;

 const poly = `POLYGON((${coords.map(c=>`${c[0]} ${c[1]}`).join(",")}))`;

await pool.query(
 `
 INSERT INTO gov_land(owner_name,phone,email,geom,total_area)
 VALUES(
   $1,$2,$3,
   ST_GeomFromText($4,4326),
   ST_Area(ST_Transform(ST_GeomFromText($4,4326),3857))
 )
 `,
 [owner, phone, email, poly]
);

 res.json({status:"saved"});
 
});

//api to retrieve encroachments
app.get("/encroachments", async(req,res)=>{
 const r=await pool.query(
   "SELECT ST_AsGeoJSON(geom) as geom FROM new_land"
 );
 res.json(r.rows);
});

// Save New Land + Detect Encroachment
app.post("/newland", async (req, res) => {

 const coords = req.body.coords;

 const poly = `POLYGON((${coords.map(c=>`${c[0]} ${c[1]}`).join(",")}))`;

 // Check intersection
 const result = await pool.query(
 `
 SELECT *
 FROM gov_land
 WHERE ST_Intersects(geom, ST_GeomFromText($1,4326))
 `,
 [poly]
 );

 if(result.rowCount > 0){

   // Calculate ONLY intersected area
   const encAreaResult = await pool.query(
   `
   SELECT ST_Area(
     ST_Transform(
       ST_Intersection(geom, ST_GeomFromText($1,4326)),
     3857)
   ) AS area
   FROM gov_land
   WHERE ST_Intersects(geom, ST_GeomFromText($1,4326))
   `,
   [poly]
   );

   const encArea = encAreaResult.rows[0].area;

   // Save encroachment with area
   await pool.query(
     "INSERT INTO new_land(geom,encroached_area) VALUES(ST_GeomFromText($1,4326),$2)",
     [poly, encArea]
   );

   const owner = result.rows[0];
   const offender=await pool.query(
    `select * from new_land where geom=ST_GeomFromText($1,4326)`,
    [poly]
   );
   const illegal=offender.rows[0];

   if(owner.email){
     await transporter.sendMail({
       from: "encroachment.alert.gov@gmail.com",
       to: owner.email,
       subject: "⚠ Land Encroachment Alert",
       html: `
         <h3>Dear ${owner.owner_name},</h3>
         <p>Your registered government land  Latitude : ${coords[0][1]} and Longitude : ${coords[0][0]} has been detected with <b>possible encroachment</b>.</p>
         <p>Your Land Area:${owner.total_area.toFixed(2)} sq.m</p>
         <p>Encroached Area: ${encArea.toFixed(2)} sq.m</p>
         <p>Time of Event : ${illegal.detected_at} </p>
         <p>Please verify immediately.</p>
         <br/>
         <p>Regards,<br/>Government Land Monitoring Authority</p>
       `
     });
   }

   return res.json({encroached:true, area: encArea.toFixed(2),gov_area:owner.total_area.toFixed(2)});
 }

 // No encroachment → don't store
 res.json({encroached:false});
});
//for displaying land owner details(get method)
app.get("/govlands", async (req,res)=>{
 const result = await pool.query(
   "SELECT owner_name, ST_AsGeoJSON(geom) as geom FROM gov_land"
 );
 res.json(result.rows);
});

app.listen(5000, () => console.log("Backend running on port 5000"));