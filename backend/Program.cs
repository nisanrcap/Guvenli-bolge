using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddDbContext<AppDb>(o => o.UseSqlite("Data Source=guvenlibolge.db"));
var app = builder.Build();

var apiKey = app.Configuration["ApiKey"];
if (string.IsNullOrWhiteSpace(apiKey))
    throw new InvalidOperationException("ApiKey ortam değişkeni tanımlı değil.");

using (var scope = app.Services.CreateScope())
    scope.ServiceProvider.GetRequiredService<AppDb>().Database.EnsureCreated();

var frontendPath = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, "..", "frontend"));
var files = new PhysicalFileProvider(frontendPath);
app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files });
app.UseStaticFiles(new StaticFileOptions { FileProvider = files });

app.MapGet("/api/health", () => new { status = "ok" });

// Buradan sonraki adresler API anahtarı ister
var api = app.MapGroup("/api").AddEndpointFilter(async (ctx, next) =>
    ctx.HttpContext.Request.Headers["X-Api-Key"] == apiKey ? await next(ctx) : Results.Unauthorized());

api.MapGet("/zones", async (string device, AppDb db) =>
    await db.Zones.Where(z => z.Device == device).ToListAsync());

api.MapPost("/zones", async (Zone zone, AppDb db) =>
{
    if (string.IsNullOrWhiteSpace(zone.Device) || zone.Radius <= 0 || !Geo.Valid(zone.Lat, zone.Lon))
        return Results.BadRequest("Geçersiz bölge");
    zone.Id = 0;
    db.Zones.Add(zone);
    await db.SaveChangesAsync();
    return Results.Ok(zone);
});

api.MapPost("/locations", async (Location location, AppDb db) =>
{
    if (string.IsNullOrWhiteSpace(location.Device) || !Geo.Valid(location.Lat, location.Lon))
        return Results.BadRequest("Geçersiz konum");

    var zones = await db.Zones.Where(z => z.Device == location.Device).ToListAsync();
    var previous = await db.Locations.Where(l => l.Device == location.Device)
        .OrderByDescending(l => l.Id).FirstOrDefaultAsync();

    // Hiçbir bölgenin içinde değilse "dışarıda"
    location.Id = 0;
    location.Time = DateTime.UtcNow;
    location.Outside = zones.Count > 0 &&
        zones.All(z => Geo.Distance(location.Lat, location.Lon, z.Lat, z.Lon) > z.Radius);
    db.Locations.Add(location);

    // Uyarı yalnızca içeriden dışarıya geçişte üretilir
    var newAlert = location.Outside && previous?.Outside != true;
    if (newAlert)
        db.Alerts.Add(new Alert { Device = location.Device, Time = location.Time });

    await db.SaveChangesAsync();
    return Results.Ok(new { location.Outside, newAlert });
});

api.MapGet("/locations/last", async (string device, AppDb db) =>
    await db.Locations.Where(l => l.Device == device).OrderByDescending(l => l.Id).FirstOrDefaultAsync()
        is { } last ? Results.Ok(last) : Results.NoContent());

api.MapGet("/alerts", async (string device, AppDb db) =>
    await db.Alerts.Where(a => a.Device == device).OrderByDescending(a => a.Id).Take(20).ToListAsync());

app.Run();

class Zone
{
    public int Id { get; set; }
    public string Device { get; set; } = "";
    public string Name { get; set; } = "";
    public double Lat { get; set; }
    public double Lon { get; set; }
    public double Radius { get; set; }
}

class Location
{
    public int Id { get; set; }
    public string Device { get; set; } = "";
    public double Lat { get; set; }
    public double Lon { get; set; }
    public bool Outside { get; set; }
    public DateTime Time { get; set; }
}

class Alert
{
    public int Id { get; set; }
    public string Device { get; set; } = "";
    public DateTime Time { get; set; }
}

class AppDb(DbContextOptions<AppDb> options) : DbContext(options)
{
    public DbSet<Zone> Zones => Set<Zone>();
    public DbSet<Location> Locations => Set<Location>();
    public DbSet<Alert> Alerts => Set<Alert>();
}

static class Geo
{
    public static bool Valid(double lat, double lon) => Math.Abs(lat) <= 90 && Math.Abs(lon) <= 180;

    // Haversine formülü: iki koordinat arası mesafe (metre)
    public static double Distance(double lat1, double lon1, double lat2, double lon2)
    {
        double Rad(double d) => d * Math.PI / 180;
        var a = Math.Pow(Math.Sin(Rad(lat2 - lat1) / 2), 2) +
                Math.Cos(Rad(lat1)) * Math.Cos(Rad(lat2)) * Math.Pow(Math.Sin(Rad(lon2 - lon1) / 2), 2);
        return 2 * 6371000 * Math.Asin(Math.Sqrt(a));
    }
}