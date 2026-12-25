FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/PhongKham-DuocSi/PhongKham-DuocSi/PhongKham-DuocSi.csproj backend/PhongKham-DuocSi/PhongKham-DuocSi/
RUN dotnet restore backend/PhongKham-DuocSi/PhongKham-DuocSi/PhongKham-DuocSi.csproj
COPY backend/PhongKham-DuocSi/PhongKham-DuocSi/ backend/PhongKham-DuocSi/PhongKham-DuocSi/
RUN dotnet publish backend/PhongKham-DuocSi/PhongKham-DuocSi/PhongKham-DuocSi.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.DuocSi.dll"]
