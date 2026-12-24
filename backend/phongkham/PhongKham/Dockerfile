FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/phongkham/PhongKham/PhongKham.csproj backend/phongkham/PhongKham/
COPY backend/phongkham/BLL/BLL.csproj backend/phongkham/BLL/
COPY backend/phongkham/DAL/DAL.csproj backend/phongkham/DAL/
COPY backend/phongkham/Model/Model.csproj backend/phongkham/Model/
RUN dotnet restore backend/phongkham/PhongKham/PhongKham.csproj
COPY backend/phongkham/PhongKham/ backend/phongkham/PhongKham/
COPY backend/phongkham/ backend/phongkham/
RUN dotnet publish backend/phongkham/PhongKham/PhongKham.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.Clinic.dll"]
