FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/PhongKham-BenhNhan/PhongKham-BenhNhan/PhongKham-BenhNhan.csproj backend/PhongKham-BenhNhan/PhongKham-BenhNhan/
RUN dotnet restore backend/PhongKham-BenhNhan/PhongKham-BenhNhan/PhongKham-BenhNhan.csproj
COPY backend/PhongKham-BenhNhan/PhongKham-BenhNhan/ backend/PhongKham-BenhNhan/PhongKham-BenhNhan/
RUN dotnet publish backend/PhongKham-BenhNhan/PhongKham-BenhNhan/PhongKham-BenhNhan.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.BenhNhan.dll"]
